const { spawn } = require("node:child_process");
const net = require("node:net");
const path = require("node:path");
require("dotenv").config({ path: path.resolve(__dirname, "..", ".env") });

const services = [
  { name: "Backend", port: Number(process.env.BACKEND_PORT || 3001), script: "../backend/server.js" },
  { name: "Frontend", port: Number(process.env.FRONTEND_PORT || 5173), script: "../frontend/server.js" }
];

if (services.some(({ port }) => !Number.isInteger(port) || port < 1 || port > 65535)) {
  throw new Error("BACKEND_PORT and FRONTEND_PORT must be integers between 1 and 65535.");
}
if (services[0].port === services[1].port) {
  throw new Error("BACKEND_PORT and FRONTEND_PORT must be different.");
}

function isPortInUse(port) {
  return new Promise((resolve) => {
    const socket = net.createConnection({ host: "127.0.0.1", port });
    socket.setTimeout(500);
    socket.once("connect", () => {
      socket.destroy();
      resolve(true);
    });
    socket.once("error", () => resolve(false));
    socket.once("timeout", () => {
      socket.destroy();
      resolve(false);
    });
  });
}

async function main() {
  for (const service of services) {
    if (await isPortInUse(service.port)) {
      console.error(`${service.name} port ${service.port} is already in use. Stop the existing dev server before running npm run dev.`);
      process.exitCode = 1;
      return;
    }
  }

  const children = [];
  let stopping = false;
  function stop(exitCode) {
    if (stopping) return;
    stopping = true;
    process.exitCode = exitCode;
    for (const child of children) {
      if (child.exitCode === null && !child.killed) child.kill();
    }
  }

  for (const service of services) {
    const child = spawn(process.execPath, [path.resolve(__dirname, service.script)], {
      env: process.env,
      stdio: "inherit"
    });
    children.push(child);
    child.once("error", (error) => {
      console.error(`Could not start ${service.name.toLowerCase()} server:`, error);
      stop(1);
    });
    child.once("exit", (code) => {
      if (!stopping) {
        if (code !== 0) console.error(`${service.name} server exited with code ${code}.`);
        stop(code || 1);
      }
    });
  }

  process.once("SIGINT", () => stop(0));
  process.once("SIGTERM", () => stop(0));
}

main().catch((error) => {
  console.error("Could not start development servers:", error);
  process.exitCode = 1;
});
