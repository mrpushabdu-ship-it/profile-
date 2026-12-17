const { randomBytes, scrypt } = require("node:crypto");
const { StringDecoder } = require("node:string_decoder");
const { promisify } = require("node:util");

const scryptAsync = promisify(scrypt);

async function hashPassword(password) {
  if (typeof password !== "string" || password.length < 12 || Buffer.byteLength(password) > 1024) {
    throw new Error("Admin passwords must be at least 12 characters and no more than 1024 bytes.");
  }
  const salt = randomBytes(16);
  const hash = await scryptAsync(password, salt, 64, {
    N: 1 << 14,
    r: 8,
    p: 1,
    maxmem: 64 * 1024 * 1024
  });
  return `scrypt$${salt.toString("hex")}$${hash.toString("hex")}`;
}

function readHiddenPassword() {
  if (!process.stdin.isTTY || typeof process.stdin.setRawMode !== "function") {
    throw new Error("Run this command in an interactive terminal so the password stays hidden.");
  }

  return new Promise((resolve, reject) => {
    const decoder = new StringDecoder("utf8");
    let password = "";
    let finished = false;
    process.stdout.write("Admin password (input hidden, minimum 12 characters): ");
    process.stdin.setRawMode(true);
    process.stdin.resume();

    function finish(error) {
      if (finished) return;
      finished = true;
      process.stdin.removeListener("data", handleInput);
      process.stdin.setRawMode(false);
      process.stdin.pause();
      process.stdout.write("\n");
      if (error) reject(error);
      else resolve(password);
    }

    function handleInput(chunk) {
      for (const character of decoder.write(chunk)) {
        if (character === "\u0003") {
          finish(new Error("Password generation cancelled."));
          return;
        }
        if (character === "\r" || character === "\n") {
          finish();
          return;
        }
        if (character === "\u007f" || character === "\b") {
          const characters = Array.from(password);
          if (characters.length) {
            characters.pop();
            password = characters.join("");
            process.stdout.write("\b \b");
          }
          continue;
        }
        if (character < " " || character === "\u007f") continue;
        password += character;
        process.stdout.write("*");
      }
    }

    process.stdin.on("data", handleInput);
  });
}

async function main() {
  const password = await readHiddenPassword();
  const passwordHash = await hashPassword(password);
  process.stdout.write(`ADMIN_PASSWORD_HASH=${passwordHash}\n`);
}

if (require.main === module) {
  main().catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
}

module.exports = { hashPassword };
