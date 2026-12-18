const http = require("node:http");
const path = require("node:path");
require("dotenv").config({ path: path.resolve(__dirname, "..", ".env") });

const functionHandlers = new Map([
  ["/.netlify/functions/admin-auth", require("./netlify/functions/admin-auth").handler],
  ["/.netlify/functions/messages", require("./netlify/functions/messages").handler]
]);
const port = Number(process.env.PORT || process.env.BACKEND_PORT || 3001);
const frontendOrigin = process.env.FRONTEND_ORIGIN
  ? new URL(process.env.FRONTEND_ORIGIN).origin
  : "";

if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error("BACKEND_PORT must be an integer between 1 and 65535.");
}

const server = http.createServer((request, response) => {
  const isAllowedOrigin = Boolean(frontendOrigin) && request.headers.origin === frontendOrigin;
  if (isAllowedOrigin) {
    response.setHeader("Access-Control-Allow-Origin", frontendOrigin);
    response.setHeader("Access-Control-Allow-Credentials", "true");
    response.setHeader("Vary", "Origin");
  }

  if (request.method === "OPTIONS") {
    if (!isAllowedOrigin) {
      response.writeHead(403);
      response.end();
      return;
    }

    response.writeHead(204, {
      "Access-Control-Allow-Methods": "GET, POST, PATCH, DELETE, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type"
    });
    response.end();
    return;
  }

  let pathname;
  try {
    pathname = decodeURIComponent(new URL(request.url, "http://localhost").pathname);
  } catch {
    response.writeHead(400);
    response.end("Bad Request");
    return;
  }

  if (pathname === "/" || pathname === "/healthz") {
    response.writeHead(200, { "Content-Type": "application/json" });
    response.end(JSON.stringify({ status: "ok", message: "Portfolio API is running." }));
    return;
  }

  const functionHandler = functionHandlers.get(pathname);
  if (!functionHandler) {
    response.writeHead(404);
    response.end("Not Found");
    return;
  }

  handleFunction(request, response, functionHandler);
});

server.on("error", (error) => {
  if (error.code === "EADDRINUSE") {
    console.error(`Backend port ${port} is already in use. Stop the other process or set BACKEND_PORT to a free port.`);
  } else {
    console.error("Could not start the backend server:", error);
  }
  process.exitCode = 1;
});

async function handleFunction(request, response, handler) {
  try {
    const body = request.method === "GET" ? "" : await readRequestBody(request);
    const url = new URL(request.url, `http://${request.headers.host || "localhost"}`);
    const result = await handler({
      httpMethod: request.method,
      headers: request.headers,
      body,
      queryStringParameters: Object.fromEntries(url.searchParams.entries()),
      requestContext: { identity: { sourceIp: request.socket.remoteAddress } },
      isBase64Encoded: false
    });
    response.writeHead(result.statusCode, result.headers || {});
    response.end(result.body || "");
  } catch (error) {
    const statusCode = error.statusCode || 500;
    if (statusCode === 500) console.error("Local function request failed:", error);
    response.writeHead(statusCode, { "Content-Type": "application/json; charset=utf-8" });
    response.end(JSON.stringify({
      message: statusCode === 413 ? "Request is too large." : "The request could not be completed."
    }));
  }
}

async function readRequestBody(request) {
  const chunks = [];
  let bytes = 0;
  let tooLarge = false;
  for await (const chunk of request) {
    bytes += chunk.length;
    if (bytes > 8192) {
      tooLarge = true;
    } else {
      chunks.push(chunk);
    }
  }
  if (tooLarge) throw Object.assign(new Error("Request is too large."), { statusCode: 413 });
  return Buffer.concat(chunks).toString("utf8");
}

server.listen(port, "0.0.0.0", () => {
  console.log(`Portfolio API ready at http://127.0.0.1:${port}`);
});
