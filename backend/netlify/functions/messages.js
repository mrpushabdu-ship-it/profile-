const { createHmac } = require("node:crypto");
const mongoose = require("mongoose");
const nodemailer = require("nodemailer");
const {
  getContactRateLimitCollection,
  getMessagesCollection,
  isAdminSessionValid,
  jsonResponse,
  parseJsonBody
} = require("./_shared");

const MESSAGE_PAGE_SIZE = 25;
const SUBMISSION_WINDOW_MS = 15 * 60 * 1000;
const MAX_SUBMISSIONS_PER_WINDOW = 5;

function smtpConfiguration() {
  const host = process.env.SMTP_HOST;
  const port = Number(process.env.SMTP_PORT || 587);
  const user = process.env.SMTP_USER;
  const pass = process.env.SMTP_PASS;
  if (!host || !user || !pass || !Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error("SMTP configuration is incomplete.");
  }
  return {
    host,
    port,
    secure: port === 465,
    auth: { user, pass },
    from: process.env.SMTP_FROM || user,
    to: process.env.CONTACT_TO_EMAIL
      || process.env.CONTACT_EMAIL
      || "abdusalimmrpush@gmail.com"
  };
}

function validateMessage(body) {
  if (typeof body.website === "string" && body.website.trim()) {
    return { error: "Unable to submit this message." };
  }

  const clean = (value) => value.replace(/\u0000/g, "").trim();
  const name = typeof body.name === "string" ? clean(body.name) : "";
  const email = typeof body.email === "string" ? clean(body.email) : "";
  const subject = typeof body.subject === "string" ? clean(body.subject) : "";
  const message = typeof body.message === "string" ? clean(body.message) : "";

  if (!name || name.length > 100 || /[\r\n]/.test(name)) {
    return { error: "Enter a name of 1 to 100 characters." };
  }
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return { error: "Enter a valid email address." };
  }
  if (!subject || subject.length > 160 || /[\r\n]/.test(subject)) {
    return { error: "Enter a subject of 1 to 160 characters." };
  }
  if (!message || message.length > 5000) {
    return { error: "Your message must be between 1 and 5000 characters." };
  }
  return { value: { name, email, subject, message } };
}

function clientKey(event) {
  const headers = event.headers || {};
  return headers["x-nf-client-connection-ip"]
    || event.requestContext?.identity?.sourceIp
    || (headers["x-forwarded-for"] || "unknown").split(",")[0].trim();
}

function isRateLimited(event, attempts, now = Date.now()) {
  const secret = process.env.SESSION_SECRET;
  if (!secret || Buffer.byteLength(secret) < 32) {
    throw Object.assign(new Error("Set SESSION_SECRET to enable secure submission rate limiting."), { statusCode: 503 });
  }
  const bucketStart = Math.floor(now / SUBMISSION_WINDOW_MS) * SUBMISSION_WINDOW_MS;
  const hashedClient = createHmac("sha256", secret).update(clientKey(event)).digest("hex");
  return attempts.findOneAndUpdate(
    { _id: `${bucketStart}:${hashedClient}` },
    {
      $inc: { count: 1 },
      $setOnInsert: { expiresAt: new Date(bucketStart + (2 * SUBMISSION_WINDOW_MS)) }
    },
    { upsert: true, new: true, setDefaultsOnInsert: true }
  ).then((record) => {
    if (!record || !Number.isInteger(record.count)) {
      throw new Error("Could not verify the submission rate limit.");
    }
    return record.count > MAX_SUBMISSIONS_PER_WINDOW;
  });
}

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function getListParameters(event) {
  const params = event.queryStringParameters || {};
  const page = Number(params.page || 1);
  const status = params.status || "all";
  const search = typeof params.q === "string" ? params.q.trim() : "";
  if (!Number.isInteger(page) || page < 1 || page > 100000) {
    return { error: "Page number is invalid." };
  }
  if (!["all", "read", "unread"].includes(status)) {
    return { error: "Message filter is invalid." };
  }
  if (search.length > 100) {
    return { error: "Search text must be 100 characters or fewer." };
  }
  return { page, status, search };
}

function createHandler(dependencies = {}) {
  const loadCollection = dependencies.getMessagesCollection || getMessagesCollection;
  const loadRateLimitCollection = dependencies.getContactRateLimitCollection || getContactRateLimitCollection;
  const validateSession = dependencies.isAdminSessionValid || isAdminSessionValid;
  const getMailConfig = dependencies.smtpConfiguration || smtpConfiguration;
  const sendNotification = dependencies.sendNotification || (async (record, mail) => {
    const transporter = nodemailer.createTransport({
      host: mail.host,
      port: mail.port,
      secure: mail.secure,
      auth: mail.auth
    });
    await transporter.sendMail({
      from: mail.from,
      to: mail.to,
      replyTo: record.email,
      subject: `New portfolio message: ${record.subject}`,
      text: `Name: ${record.name}\nEmail: ${record.email}\nSubject: ${record.subject}\n\n${record.message}`
    });
  });
  const checkRateLimit = dependencies.isRateLimited || (async (event) => (
    isRateLimited(event, await loadRateLimitCollection())
  ));

  async function saveMessage(event) {
    let body;
    try {
      body = parseJsonBody(event);
    } catch (error) {
      return jsonResponse(error.statusCode || 400, { message: error.message });
    }

    const validation = validateMessage(body);
    if (validation.error) return jsonResponse(400, { message: validation.error });
    let collection;
    try {
      collection = await loadCollection();
      if (await checkRateLimit(event)) {
        return jsonResponse(429, { message: "Too many messages were submitted. Please try again later." });
      }
    } catch (error) {
      console.error("Could not access contact message storage:", error);
      return jsonResponse(error.statusCode || 503, { message: "Message service is temporarily unavailable." });
    }

    let record;
    try {
      record = await collection.create({
        ...validation.value,
        isRead: false,
        createdAt: new Date()
      });
    } catch (error) {
      console.error("Could not save contact message:", error);
      return jsonResponse(500, { message: "The message could not be saved. Please try again later." });
    }

    try {
      const mail = getMailConfig();
      await sendNotification(record, mail);
    } catch (error) {
      console.error("Message was saved, but its email notification failed:", error);
      return jsonResponse(202, {
        saved: true,
        emailSent: false,
        message: "Your message was saved, but the email notification could not be sent."
      });
    }

    return jsonResponse(201, {
      saved: true,
      emailSent: true,
      message: "Your message has been sent successfully!"
    });
  }

  async function listMessages(event) {
    const params = getListParameters(event);
    if (params.error) return jsonResponse(400, { message: params.error });

    try {
      const collection = await loadCollection();
      const filters = [];
      if (params.status === "read") filters.push({ isRead: true });
      if (params.status === "unread") filters.push({ isRead: { $ne: true } });
      if (params.search) {
        const search = new RegExp(escapeRegex(params.search), "i");
        filters.push({
          $or: [
            { name: search },
            { email: search },
            { subject: search },
            { message: search }
          ]
        });
      }
      const filter = filters.length > 1 ? { $and: filters } : filters[0] || {};
      const total = await collection.countDocuments(filter);
      const pageCount = Math.max(1, Math.ceil(total / MESSAGE_PAGE_SIZE));
      const page = Math.min(params.page, pageCount);
      const [messages, unreadCount] = await Promise.all([
        collection.find(filter)
          .select("name email subject message isRead createdAt")
          .sort({ createdAt: -1, _id: -1 })
          .skip((page - 1) * MESSAGE_PAGE_SIZE)
          .limit(MESSAGE_PAGE_SIZE)
          .lean()
          .exec(),
        collection.countDocuments({ isRead: { $ne: true } })
      ]);

      return jsonResponse(200, {
        messages: messages.map((message) => ({
          id: message._id.toString(),
          name: message.name,
          email: message.email,
          subject: message.subject || "(No subject)",
          message: message.message,
          isRead: message.isRead === true,
          createdAt: message.createdAt
        })),
        total,
        unreadCount,
        page,
        pageCount
      });
    } catch (error) {
      console.error("Could not load saved messages:", error);
      return jsonResponse(error.statusCode || 500, {
        message: error.statusCode ? error.message : "Saved messages could not be loaded."
      });
    }
  }

  async function updateReadStatus(event) {
    let body;
    try {
      body = parseJsonBody(event, 2048);
    } catch (error) {
      return jsonResponse(error.statusCode || 400, { message: error.message });
    }
    if (typeof body.id !== "string" || !mongoose.Types.ObjectId.isValid(body.id) || typeof body.isRead !== "boolean") {
      return jsonResponse(400, { message: "A valid message ID and read status are required." });
    }

    try {
      const collection = await loadCollection();
      const result = await collection.updateOne(
        { _id: new mongoose.Types.ObjectId(body.id) },
        { $set: { isRead: body.isRead } }
      );
      if (!result.matchedCount) return jsonResponse(404, { message: "Message was not found." });
      return jsonResponse(200, { updated: true, isRead: body.isRead });
    } catch (error) {
      console.error("Could not update message read status:", error);
      return jsonResponse(error.statusCode || 500, {
        message: error.statusCode ? error.message : "The message status could not be updated."
      });
    }
  }

  async function deleteMessage(event) {
    let body;
    try {
      body = parseJsonBody(event, 2048);
    } catch (error) {
      return jsonResponse(error.statusCode || 400, { message: error.message });
    }
    if (typeof body.id !== "string" || !mongoose.Types.ObjectId.isValid(body.id)) {
      return jsonResponse(400, { message: "A valid message ID is required." });
    }

    try {
      const collection = await loadCollection();
      const result = await collection.deleteOne({ _id: new mongoose.Types.ObjectId(body.id) });
      if (!result.deletedCount) return jsonResponse(404, { message: "Message was not found." });
      return jsonResponse(200, { deleted: true });
    } catch (error) {
      console.error("Could not delete saved message:", error);
      return jsonResponse(error.statusCode || 500, {
        message: error.statusCode ? error.message : "The message could not be deleted."
      });
    }
  }

  return async (event) => {
    if (event.httpMethod === "POST") return saveMessage(event);

    if (["GET", "PATCH", "DELETE"].includes(event.httpMethod)) {
      if (!validateSession(event)) {
        return jsonResponse(401, { message: "Sign in to manage saved messages." });
      }
      if (event.httpMethod === "GET") return listMessages(event);
      if (event.httpMethod === "PATCH") return updateReadStatus(event);
      return deleteMessage(event);
    }

    return jsonResponse(405, { message: "Method not allowed." }, { Allow: "GET, POST, PATCH, DELETE" });
  };
}

exports.handler = createHandler();
exports.createHandler = createHandler;
exports.isRateLimited = isRateLimited;
