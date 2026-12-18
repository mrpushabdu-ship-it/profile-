const assert = require("node:assert/strict");
const test = require("node:test");
const mongoose = require("mongoose");
const { ObjectId } = mongoose.Types;
const adminAuth = require("../backend/netlify/functions/admin-auth");
const messagesModule = require("../backend/netlify/functions/messages");
const shared = require("../backend/netlify/functions/_shared");
const ContactMessage = require("../backend/netlify/functions/models/ContactMessage");
const ContactRateLimit = require("../backend/netlify/functions/models/ContactRateLimit");
const { hashPassword } = require("../scripts/hash-admin-password");

function request(httpMethod, body = "", headers = {}, queryStringParameters = {}) {
  return { httpMethod, body, headers, queryStringParameters, isBase64Encoded: false };
}

function makeMessage(overrides = {}) {
  return {
    name: "Abdi Example",
    email: "abdi@example.com",
    subject: "Portfolio project",
    message: "I would like to discuss a project.",
    website: "",
    ...overrides
  };
}

function createMemoryCollection(initial = []) {
  const records = initial.map((record) => ({
    _id: record._id || new ObjectId(),
    isRead: false,
    createdAt: new Date(),
    ...record
  }));

  function matches(record, filter) {
    if (filter.$and && !filter.$and.every((part) => matches(record, part))) return false;
    if (filter.$or && !filter.$or.some((part) => matches(record, part))) return false;
    return Object.entries(filter).every(([key, condition]) => {
      if (key === "$and" || key === "$or") return true;
      const value = record[key];
      if (condition instanceof RegExp) return condition.test(String(value || ""));
      if (condition && typeof condition === "object" && "$ne" in condition) {
        return value !== condition.$ne;
      }
      if (condition instanceof ObjectId) return value instanceof ObjectId && value.equals(condition);
      return value === condition;
    });
  }

  return {
    records,
    async create(record) {
      const saved = {
        _id: new ObjectId(),
        isRead: false,
        createdAt: new Date(),
        ...record
      };
      records.push(saved);
      return saved;
    },
    find(filter) {
      let sortOptions = {};
      let offset = 0;
      let pageSize = Infinity;
      const query = {
        select() {
          return query;
        },
        sort(sortOptions) {
          query.sortOptions = sortOptions;
          return query;
        },
        skip(count) {
          offset = count;
          return query;
        },
        limit(count) {
          pageSize = count;
          return query;
        },
        lean() {
          return query;
        },
        async exec() {
          sortOptions = query.sortOptions || sortOptions;
          const found = records.filter((record) => matches(record, filter));
          found.sort((left, right) => {
            for (const [field, direction] of Object.entries(sortOptions)) {
              const leftValue = field === "_id" ? left[field].toString() : left[field];
              const rightValue = field === "_id" ? right[field].toString() : right[field];
              if (leftValue === rightValue) continue;
              return direction * (leftValue < rightValue ? -1 : 1);
            }
            return 0;
          });
          return found.slice(offset, offset + pageSize);
        }
      };
      return query;
    },
    async countDocuments(filter) {
      return records.filter((record) => matches(record, filter)).length;
    },
    async updateOne(filter, update) {
      const record = records.find((item) => matches(item, filter));
      if (!record) return { matchedCount: 0 };
      Object.assign(record, update.$set);
      return { matchedCount: 1 };
    },
    async deleteOne(filter) {
      const index = records.findIndex((record) => matches(record, filter));
      if (index < 0) return { deletedCount: 0 };
      records.splice(index, 1);
      return { deletedCount: 1 };
    }
  };
}

test("Mongoose models define persistent contact and expiring rate-limit records", () => {
  assert.equal(ContactMessage.modelName, "ContactMessage");
  assert.equal(ContactMessage.collection.collectionName, "messages");
  for (const field of ["name", "email", "subject", "message", "createdAt", "isRead"]) {
    assert.ok(ContactMessage.schema.path(field), `ContactMessage is missing ${field}`);
  }
  assert.equal(ContactMessage.schema.path("isRead").defaultValue, false);
  assert.equal(ContactRateLimit.collection.collectionName, "contact_rate_limits");
  assert.equal(ContactRateLimit.schema.path("_id").instance, "String");
  assert.ok(ContactRateLimit.schema.indexes().some(([fields, options]) => (
    fields.expiresAt === 1 && options.expireAfterSeconds === 0
  )));
});

test("saved message list and delete require an admin session", async () => {
  const list = await messagesModule.handler(request("GET"));
  const remove = await messagesModule.handler(request("DELETE", JSON.stringify({ id: "507f1f77bcf86cd799439011" })));
  const update = await messagesModule.handler(request("PATCH", JSON.stringify({
    id: "507f1f77bcf86cd799439011",
    isRead: true
  })));

  assert.equal(list.statusCode, 401);
  assert.equal(remove.statusCode, 401);
  assert.equal(update.statusCode, 401);
});

test("public submissions validate name, email, subject and message before services", async () => {
  const handler = messagesModule.createHandler({
    getMessagesCollection: async () => {
      throw new Error("Storage should not be reached for invalid input.");
    }
  });
  const response = await handler(request("POST", JSON.stringify(makeMessage({
    name: "",
    email: "not-an-email",
    subject: ""
  }))));

  assert.equal(response.statusCode, 400);
  assert.match(JSON.parse(response.body).message, /name/i);
});

test("valid submissions are saved and trigger email notifications", async () => {
  const collection = createMemoryCollection();
  const notifications = [];
  const handler = messagesModule.createHandler({
    getMessagesCollection: async () => collection,
    smtpConfiguration: () => ({ to: "admin@example.com" }),
    sendNotification: async (record) => notifications.push(record),
    isRateLimited: async () => false
  });

  const response = await handler(request("POST", JSON.stringify(makeMessage())));
  const result = JSON.parse(response.body);

  assert.equal(response.statusCode, 201);
  assert.equal(result.saved, true);
  assert.equal(result.emailSent, true);
  assert.equal(collection.records.length, 1);
  assert.equal(collection.records[0].subject, "Portfolio project");
  assert.equal(collection.records[0].isRead, false);
  assert.equal(notifications[0].email, "abdi@example.com");
  assert.equal(result.message, "Your message has been sent successfully!");
});

test("saved submissions report email delivery failures without a false success", async () => {
  const collection = createMemoryCollection();
  const handler = messagesModule.createHandler({
    getMessagesCollection: async () => collection,
    smtpConfiguration: () => ({ to: "admin@example.com" }),
    sendNotification: async () => {
      throw new Error("SMTP unavailable");
    },
    isRateLimited: async () => false
  });

  const response = await handler(request("POST", JSON.stringify(makeMessage())));
  const result = JSON.parse(response.body);

  assert.equal(response.statusCode, 202);
  assert.equal(result.saved, true);
  assert.equal(result.emailSent, false);
  assert.match(result.message, /email notification could not be sent/i);
  assert.equal(collection.records.length, 1);
});

test("incomplete SMTP configuration is logged without preventing message persistence", async () => {
  const collection = createMemoryCollection();
  const loggedErrors = [];
  const originalConsoleError = console.error;
  console.error = (...args) => loggedErrors.push(args);
  const handler = messagesModule.createHandler({
    getMessagesCollection: async () => collection,
    isAdminSessionValid: () => true,
    smtpConfiguration: () => {
      throw new Error("SMTP configuration is incomplete.");
    },
    isRateLimited: async () => false
  });

  let response;
  try {
    response = await handler(request("POST", JSON.stringify(makeMessage())));
  } finally {
    console.error = originalConsoleError;
  }

  const result = JSON.parse(response.body);
  assert.equal(response.statusCode, 202);
  assert.equal(result.saved, true);
  assert.equal(result.emailSent, false);
  assert.match(result.message, /message was saved/i);
  assert.doesNotMatch(result.message, /SMTP|server environment/i);
  assert.equal(collection.records.length, 1);
  assert.equal(loggedErrors.length, 1);

  const inbox = await handler(request("GET"));
  const inboxResult = JSON.parse(inbox.body);
  assert.equal(inbox.statusCode, 200);
  assert.equal(inboxResult.total, 1);
  assert.equal(inboxResult.messages[0].name, "Abdi Example");
});

test("MongoDB connection failures return a safe service error", async () => {
  const originalUri = process.env.MONGODB_URI;
  const originalConnect = mongoose.connect;
  const originalConsoleError = console.error;
  const uri = "mongodb+srv://private-user:private-password@example.mongodb.net/portfolio";
  const loggedErrors = [];
  process.env.MONGODB_URI = uri;
  mongoose.connect = async (configuredUri) => {
    assert.equal(configuredUri, uri);
    throw new Error(`Could not connect to ${configuredUri}`);
  };
  console.error = (...args) => loggedErrors.push(args);

  try {
    const handler = messagesModule.createHandler();
    const response = await handler(request("POST", JSON.stringify(makeMessage())));
    assert.equal(response.statusCode, 503);
    assert.deepEqual(JSON.parse(response.body), {
      message: "Message service is temporarily unavailable."
    });
    assert.equal(response.body.includes("private-password"), false);
    assert.equal(loggedErrors.length, 1);
  } finally {
    mongoose.connect = originalConnect;
    console.error = originalConsoleError;
    if (originalUri === undefined) delete process.env.MONGODB_URI;
    else process.env.MONGODB_URI = originalUri;
  }
});

test("public submission rate limit blocks the sixth message in a window", async () => {
  const collection = createMemoryCollection();
  let submissions = 0;
  const handler = messagesModule.createHandler({
    getMessagesCollection: async () => collection,
    smtpConfiguration: () => ({}),
    sendNotification: async () => {},
    isRateLimited: async () => {
      submissions += 1;
      return submissions > 5;
    }
  });

  const responses = [];
  for (let index = 0; index < 6; index += 1) {
    responses.push(await handler(request("POST", JSON.stringify(makeMessage()), {
      "x-nf-client-connection-ip": "192.0.2.10"
    })));
  }

  assert.equal(responses.slice(0, 5).every((response) => response.statusCode === 201), true);
  assert.equal(responses[5].statusCode, 429);
  assert.equal(collection.records.length, 5);
});

test("persistent rate limiter enforces per-client limits without storing raw IPs", async () => {
  const originalSecret = process.env.SESSION_SECRET;
  process.env.SESSION_SECRET = "test-only-session-secret-that-is-long-enough";
  const counters = new Map();
  const collection = {
    async findOneAndUpdate(filter, update) {
      const current = counters.get(filter._id) || { count: 0 };
      current.count += update.$inc.count;
      counters.set(filter._id, current);
      return current;
    }
  };

  try {
    const responses = [];
    for (let index = 0; index < 6; index += 1) {
      responses.push(await messagesModule.isRateLimited(request("POST", "", {
        "x-nf-client-connection-ip": "192.0.2.10"
      }), collection, 1000));
    }
    assert.deepEqual(responses, [false, false, false, false, false, true]);
    assert.equal(Array.from(counters.keys())[0].includes("192.0.2.10"), false);
  } finally {
    if (originalSecret === undefined) delete process.env.SESSION_SECRET;
    else process.env.SESSION_SECRET = originalSecret;
  }
});

test("admin inbox searches, marks read and deletes saved messages", async () => {
  const collection = createMemoryCollection([
    { name: "Abdi", email: "abdi@example.com", subject: "Alpha+ project", message: "Details", isRead: false },
    { name: "Another", email: "another@example.com", subject: "Other", message: "No match", isRead: false }
  ]);
  const handler = messagesModule.createHandler({
    getMessagesCollection: async () => collection,
    isAdminSessionValid: (event) => event.headers.cookie === "admin=ok"
  });
  const headers = { cookie: "admin=ok" };

  const list = await handler(request("GET", "", headers, { q: "Alpha+", status: "unread", page: "1" }));
  const listed = JSON.parse(list.body);
  assert.equal(list.statusCode, 200);
  assert.equal(listed.total, 1);
  assert.equal(listed.messages[0].subject, "Alpha+ project");

  const id = listed.messages[0].id;
  const update = await handler(request("PATCH", JSON.stringify({ id, isRead: true }), headers));
  assert.equal(update.statusCode, 200);
  assert.equal(collection.records.find((record) => record._id.toString() === id).isRead, true);

  const remove = await handler(request("DELETE", JSON.stringify({ id }), headers));
  assert.equal(remove.statusCode, 200);
  assert.equal(collection.records.length, 1);
});

test("admin login issues and clears an HttpOnly session using a password hash", async () => {
  const originalHash = process.env.ADMIN_PASSWORD_HASH;
  const originalSecret = process.env.SESSION_SECRET;
  const originalFrontendOrigin = process.env.FRONTEND_ORIGIN;
  const password = "test-only-admin-password";
  process.env.ADMIN_PASSWORD_HASH = await hashPassword(password);
  process.env.SESSION_SECRET = "test-only-session-secret-that-is-long-enough";
  delete process.env.FRONTEND_ORIGIN;

  try {
    const login = await adminAuth.handler(request("POST", JSON.stringify({ password })));
    assert.equal(login.statusCode, 200);
    assert.match(login.headers["Set-Cookie"], /HttpOnly/);
    assert.match(login.headers["Set-Cookie"], /SameSite=Strict/);

    const cookie = login.headers["Set-Cookie"].split(";")[0];
    const status = await adminAuth.handler(request("GET", "", { cookie }));
    assert.deepEqual(JSON.parse(status.body), { authenticated: true });

    const logout = await adminAuth.handler(request("DELETE", "", { cookie }));
    assert.match(logout.headers["Set-Cookie"], /Max-Age=0/);

    process.env.FRONTEND_ORIGIN = "https://portfolio.example";
    const crossOriginLogin = await adminAuth.handler(request("POST", JSON.stringify({ password }), {
      "x-forwarded-proto": "https"
    }));
    assert.match(crossOriginLogin.headers["Set-Cookie"], /SameSite=None/);
    assert.match(crossOriginLogin.headers["Set-Cookie"], /Secure/);
  } finally {
    if (originalHash === undefined) delete process.env.ADMIN_PASSWORD_HASH;
    else process.env.ADMIN_PASSWORD_HASH = originalHash;
    if (originalSecret === undefined) delete process.env.SESSION_SECRET;
    else process.env.SESSION_SECRET = originalSecret;
    if (originalFrontendOrigin === undefined) delete process.env.FRONTEND_ORIGIN;
    else process.env.FRONTEND_ORIGIN = originalFrontendOrigin;
  }
});
