const { createHmac, scrypt, timingSafeEqual } = require("node:crypto");
const { promisify } = require("node:util");
const mongoose = require("mongoose");
const ContactMessage = require("./models/ContactMessage");
const ContactRateLimit = require("./models/ContactRateLimit");

const SESSION_COOKIE = "portfolio_admin";
const SESSION_TTL_SECONDS = 8 * 60 * 60;
const scryptAsync = promisify(scrypt);
let mongoConnectionPromise;
let rateLimitIndexPromise;

function jsonResponse(statusCode, payload, headers = {}) {
  return {
    statusCode,
    headers: {
      "Cache-Control": "no-store",
      "Content-Type": "application/json; charset=utf-8",
      "X-Content-Type-Options": "nosniff",
      ...headers
    },
    body: JSON.stringify(payload)
  };
}

function parseJsonBody(event, maxBytes = 8192) {
  const rawBody = event.isBase64Encoded
    ? Buffer.from(event.body || "", "base64").toString("utf8")
    : event.body || "";
  if (Buffer.byteLength(rawBody, "utf8") > maxBytes) {
    throw Object.assign(new Error("Request is too large."), { statusCode: 413 });
  }

  let body;
  try {
    body = JSON.parse(rawBody);
  } catch {
    throw Object.assign(new Error("Request must contain valid JSON."), { statusCode: 400 });
  }
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    throw Object.assign(new Error("Request body must be an object."), { statusCode: 400 });
  }
  return body;
}

async function connectToMongo() {
  if (!process.env.MONGODB_URI) {
    throw Object.assign(new Error("Message storage is unavailable."), { statusCode: 503 });
  }
  if (mongoose.connection.readyState === 1) return;
  if (!mongoConnectionPromise) {
    mongoConnectionPromise = mongoose.connect(process.env.MONGODB_URI, {
      ...(process.env.MONGODB_DB ? { dbName: process.env.MONGODB_DB } : {}),
      maxPoolSize: 10,
      minPoolSize: 0,
      serverSelectionTimeoutMS: 8000
    }).catch((error) => {
      mongoConnectionPromise = undefined;
      throw Object.assign(new Error("Message storage is unavailable."), {
        statusCode: 503,
        cause: error
      });
    });
  }
  await mongoConnectionPromise;
}

async function getMessagesCollection() {
  await connectToMongo();
  return ContactMessage;
}

async function getContactRateLimitCollection() {
  await connectToMongo();
  if (!rateLimitIndexPromise) {
    rateLimitIndexPromise = ContactRateLimit.init().catch((error) => {
      rateLimitIndexPromise = undefined;
      throw Object.assign(new Error("Message storage is unavailable."), {
        statusCode: 503,
        cause: error
      });
    });
  }
  await rateLimitIndexPromise;
  return ContactRateLimit;
}

mongoose.connection.on("disconnected", () => {
  mongoConnectionPromise = undefined;
  rateLimitIndexPromise = undefined;
});

function getSessionSecret() {
  const secret = process.env.SESSION_SECRET;
  if (!secret || Buffer.byteLength(secret) < 32) {
    throw Object.assign(new Error("Set SESSION_SECRET to a random value of at least 32 bytes in the server environment."), { statusCode: 503 });
  }
  return secret;
}

function createSessionToken(expiresAt) {
  const signature = createHmac("sha256", getSessionSecret())
    .update(`portfolio-admin:${expiresAt}`)
    .digest("hex");
  return `${expiresAt}.${signature}`;
}

function isAdminSessionValid(event) {
  let secret;
  try {
    secret = getSessionSecret();
  } catch {
    return false;
  }

  const headers = event.headers || {};
  const cookieHeader = headers.cookie || headers.Cookie || "";
  const cookie = cookieHeader.split(";").map((part) => part.trim())
    .find((part) => part.startsWith(`${SESSION_COOKIE}=`));
  if (!cookie) return false;

  const token = cookie.slice(SESSION_COOKIE.length + 1);
  const separator = token.indexOf(".");
  if (separator < 1) return false;

  const expiresAt = token.slice(0, separator);
  const signature = token.slice(separator + 1);
  if (!/^\d+$/.test(expiresAt) || Number(expiresAt) <= Date.now()) return false;

  const expected = createHmac("sha256", secret)
    .update(`portfolio-admin:${expiresAt}`)
    .digest();
  const received = Buffer.from(signature, "hex");
  return received.length === expected.length && timingSafeEqual(received, expected);
}

function sessionCookie(event, value, maxAge) {
  const headers = event.headers || {};
  const isHttps = Boolean(process.env.FRONTEND_ORIGIN)
    || process.env.CONTEXT === "production"
    || (process.env.URL || "").startsWith("https://")
    || (headers["x-forwarded-proto"] || "").split(",")[0] === "https";
  const secure = isHttps ? "; Secure" : "";
  const sameSite = process.env.FRONTEND_ORIGIN ? "None" : "Strict";
  return `${SESSION_COOKIE}=${value}; Path=/.netlify/functions/; HttpOnly; SameSite=${sameSite}; Max-Age=${maxAge}${secure}`;
}

async function passwordMatches(password) {
  const [algorithm, saltHex, hashHex, extra] = (process.env.ADMIN_PASSWORD_HASH || "").split("$");
  if (
    algorithm !== "scrypt"
    || extra !== undefined
    || !/^[a-f0-9]{32}$/i.test(saltHex || "")
    || !/^[a-f0-9]{128}$/i.test(hashHex || "")
    || typeof password !== "string"
    || password.length < 12
  ) {
    return false;
  }

  const salt = Buffer.from(saltHex, "hex");
  const expectedHash = Buffer.from(hashHex, "hex");
  const actualHash = await scryptAsync(password, salt, expectedHash.length, {
    N: 1 << 14,
    r: 8,
    p: 1,
    maxmem: 64 * 1024 * 1024
  });
  return timingSafeEqual(actualHash, expectedHash);
}

module.exports = {
  SESSION_TTL_SECONDS,
  createSessionToken,
  getContactRateLimitCollection,
  getMessagesCollection,
  isAdminSessionValid,
  jsonResponse,
  parseJsonBody,
  passwordMatches,
  sessionCookie
};
