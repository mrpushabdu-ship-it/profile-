const {
  SESSION_TTL_SECONDS,
  createSessionToken,
  isAdminSessionValid,
  jsonResponse,
  parseJsonBody,
  passwordMatches,
  sessionCookie
} = require("./_shared");

const failedLogins = new Map();
const MAX_FAILED_LOGINS = 5;
const LOCKOUT_MS = 15 * 60 * 1000;

function clientKey(event) {
  const headers = event.headers || {};
  return headers["x-nf-client-connection-ip"]
    || (headers["x-forwarded-for"] || "unknown").split(",")[0].trim();
}

function securePasswordConfigured() {
  const [algorithm, saltHex, hashHex, extra] = (process.env.ADMIN_PASSWORD_HASH || "").split("$");
  return algorithm === "scrypt"
    && extra === undefined
    && /^[a-f0-9]{32}$/i.test(saltHex || "")
    && /^[a-f0-9]{128}$/i.test(hashHex || "")
    && process.env.SESSION_SECRET
    && Buffer.byteLength(process.env.SESSION_SECRET) >= 32;
}

exports.handler = async (event) => {
  if (event.httpMethod === "GET") {
    return jsonResponse(200, { authenticated: isAdminSessionValid(event) });
  }

  if (event.httpMethod === "DELETE") {
    return jsonResponse(200, { authenticated: false }, {
      "Set-Cookie": sessionCookie(event, "", 0)
    });
  }

  if (event.httpMethod !== "POST") {
    return jsonResponse(405, { message: "Method not allowed." }, { Allow: "GET, POST, DELETE" });
  }

  if (!securePasswordConfigured()) {
    return jsonResponse(503, {
      message: "Set a generated ADMIN_PASSWORD_HASH and SESSION_SECRET (at least 32 bytes) in the server environment."
    });
  }

  const key = clientKey(event);
  const now = Date.now();
  const attempt = failedLogins.get(key);
  if (attempt && attempt.lockedUntil > now) {
    return jsonResponse(429, { message: "Too many failed sign-in attempts. Try again later." });
  }
  if (attempt && attempt.lockedUntil <= now) failedLogins.delete(key);

  let body;
  try {
    body = parseJsonBody(event, 2048);
  } catch (error) {
    return jsonResponse(error.statusCode || 400, { message: error.message });
  }

  if (!await passwordMatches(body.password)) {
    const current = failedLogins.get(key) || { count: 0, lockedUntil: 0 };
    current.count += 1;
    if (current.count >= MAX_FAILED_LOGINS) current.lockedUntil = now + LOCKOUT_MS;
    failedLogins.set(key, current);
    return jsonResponse(401, { message: "Admin password is incorrect." });
  }

  failedLogins.delete(key);
  const expiresAt = Date.now() + SESSION_TTL_SECONDS * 1000;
  return jsonResponse(200, { authenticated: true }, {
    "Set-Cookie": sessionCookie(event, createSessionToken(expiresAt), SESSION_TTL_SECONDS)
  });
};
