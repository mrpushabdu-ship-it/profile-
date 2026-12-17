import { requestPortfolioApi } from "./api-client.js";

const roleText = "full-stack developer";
const roleElement = document.querySelector("#typedRole");
const commandInput = document.querySelector("#commandInput");
const commandOutput = document.querySelector("#commandOutput");
const bootOutput = document.querySelector("#bootOutput");
const navToggle = document.querySelector("#navToggle");
const primaryNav = document.querySelector("#primaryNav");
const themeButton = document.querySelector("#themeButton");
const profileClock = document.querySelector("#profileClock");
const qrGeneratorForm = document.querySelector("#qrGeneratorForm");
const qrInput = document.querySelector("#qrInput");
const qrValidation = document.querySelector("#qrValidation");
const qrGeneratorOutput = document.querySelector("#qrGeneratorOutput");
const qrCanvas = document.querySelector("#qrCanvas");
const qrContent = document.querySelector("#qrContent");
const generateQrButton = document.querySelector("#generateQrButton");
const qrActionButtons = [
  document.querySelector("#shareQrButton"),
  document.querySelector("#downloadQrButton"),
  document.querySelector("#copyQrTextButton"),
  document.querySelector("#printQrButton"),
  document.querySelector("#clearQrButton")
];
const messageForm = document.querySelector("#messageForm");
const messageStatus = document.querySelector("#messageStatus");
const sendMessageButton = document.querySelector("#sendMessageButton");
const sendMessageLabel = document.querySelector("#sendMessageLabel");
const messageSpinner = document.querySelector("#messageSpinner");
const clearMessageFormButton = document.querySelector("#clearMessageForm");
const contactFields = [
  {
    input: document.querySelector("#messageName"),
    error: document.querySelector("#messageNameError"),
    label: "Full name",
    validate: (value) => value.length <= 100 && !/[\r\n]/.test(value)
  },
  {
    input: document.querySelector("#messageEmail"),
    error: document.querySelector("#messageEmailError"),
    label: "Email address",
    validate: (value) => value.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)
  },
  {
    input: document.querySelector("#messageSubject"),
    error: document.querySelector("#messageSubjectError"),
    label: "Subject",
    validate: (value) => value.length <= 160 && !/[\r\n]/.test(value)
  },
  {
    input: document.querySelector("#messageBody"),
    error: document.querySelector("#messageBodyError"),
    label: "Message",
    validate: (value) => value.length <= 5000
  }
];
const profileTimeFormatter = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Africa/Kigali",
  year: "numeric",
  month: "short",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hourCycle: "h23",
  timeZoneName: "short"
});
const DEFAULT_QR_TEXT = "https://elafabdumrpush.netlify.app/";
const MAX_QR_BYTES = 1200;
let generatedQrText = "";
let isSubmittingMessage = false;

function updateProfileClock() {
  const now = new Date();
  profileClock.dateTime = now.toISOString();
  profileClock.textContent = profileTimeFormatter.format(now);
}

updateProfileClock();
setInterval(updateProfileClock, 1000);

const bootLines = [
  "ELAF / INDEPENDENT DEVELOPER",
  "Thoughtful products. Reliable engineering.",
  "Rwanda · Working worldwide"
];

bootLines.forEach((line, index) => {
  const p = document.createElement("div");
  p.className = "boot-line";
  p.style.animationDelay = `${index * 180}ms`;
  p.textContent = `> ${line}`;
  bootOutput.appendChild(p);
});

let roleIndex = 0;
function typeRole() {
  if (roleIndex <= roleText.length) {
    roleElement.textContent = roleText.slice(0, roleIndex++);
    setTimeout(typeRole, 55);
  }
}
setTimeout(typeRole, 500);

const commands = {
  help: "Commands: <b>whoami</b>, <b>time</b>, <b>code</b>, <b>about</b>, <b>skills</b>, <b>projects</b>, <b>contact</b>, <b>qr</b>, <b>live</b>, <b>clear</b>",
  whoami: "Abdu Salim MR Push<br><span class=\"command-role\">$ full-stack developer</span>",
  name: "Abdu Salim MR Push<br><span class=\"command-role\">$ full-stack developer</span>",
  code: "<pre class=\"code-output\"><span class=\"code-keyword\">const</span> developer = {\n  name: <span class=\"code-string\">\"Abdu Salim MR Push\"</span>,\n  role: <span class=\"code-string\">\"Full-stack Developer\"</span>,\n  skills: [<span class=\"code-string\">\"JavaScript\"</span>, <span class=\"code-string\">\"React\"</span>, <span class=\"code-string\">\"Next.js\"</span>, <span class=\"code-string\">\"Node.js\"</span>]\n};</pre>",
  about: "Abdu Salim MR Push — Full-stack developer focused on modern web experiences.",
  skills: "Frontend · Backend · Databases · MongoDB · JavaScript · React · Next.js · Node.js · HTML · CSS · Git · REST APIs",
  projects: "1. Modern Next.js App (Vercel)<br>2. Interactive Web App (Netlify)<br>3. Developer Portfolio (Netlify)",
  contact: "Email: <a href=\"mailto:abdusalimmrpush@gmail.com\">abdusalimmrpush@gmail.com</a><br>WhatsApp: <a href=\"https://wa.me/250739390715\" target=\"_blank\" rel=\"noreferrer\">+250 739 390 715</a><br>WhatsApp: <a href=\"https://wa.me/250735281339\" target=\"_blank\" rel=\"noreferrer\">+250 735 281 339</a>",
  qr: "Scan the QR code in the Contact section to open <a href=\"https://elafabdumrpush.netlify.app/\" target=\"_blank\" rel=\"noreferrer\">my website</a>.",
  live: "Live site: <a href=\"https://elafabdumrpush.netlify.app/\" target=\"_blank\" rel=\"noreferrer\">https://elafabdumrpush.netlify.app/</a>"
};

function runCommand(command) {
  const normalized = command.trim().toLowerCase();
  if (!normalized) return;
  if (normalized === "time") {
    commandOutput.textContent = `> Kigali time: ${profileTimeFormatter.format(new Date())}`;
    return;
  }
  if (normalized === "clear") {
    commandOutput.textContent = "";
    return;
  }
  if (normalized in commands) {
    commandOutput.innerHTML = `> ${commands[normalized]}`;
  } else {
    commandOutput.innerHTML = `> command not found: ${command.replace(/[<>]/g, "")}. Type <b>help</b> for available commands.`;
  }

  if (["about", "skills", "projects", "contact"].includes(normalized)) {
    document.querySelector(`#${normalized}`)?.scrollIntoView({ behavior: "smooth", block: "center" });
  }
  if (normalized === "qr") {
    document.querySelector("#qr-generator")?.scrollIntoView({ behavior: "smooth", block: "center" });
  }
  if (normalized === "live") {
    window.open("https://elafabdumrpush.netlify.app/", "_blank", "noopener,noreferrer");
  }
}

commandInput.addEventListener("keydown", (event) => {
  if (event.key === "Enter") {
    runCommand(commandInput.value);
    commandInput.value = "";
  }
});

document.querySelectorAll("[data-command]").forEach((button) => {
  button.addEventListener("click", () => runCommand(button.dataset.command));
});

function setMessageStatus(message, state = "") {
  messageStatus.textContent = message;
  messageStatus.className = `form-status${state ? ` is-${state}` : ""}`;
}

function validateContactField(field, showRequired = false) {
  const value = field.input.value.trim();
  let error = "";
  if (!value) {
    if (showRequired || field.touched) error = `${field.label} is required.`;
  } else if (!field.validate(value)) {
    error = field.label === "Email address"
      ? "Enter a valid email address."
      : `${field.label} is too long or contains invalid line breaks.`;
  }
  field.error.textContent = error;
  field.input.setAttribute("aria-invalid", String(Boolean(error)));
  return !error;
}

contactFields.forEach((field) => {
  field.input.addEventListener("input", () => {
    field.touched = true;
    validateContactField(field);
  });
  field.input.addEventListener("blur", () => {
    field.touched = true;
    validateContactField(field);
  });
});

messageForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (isSubmittingMessage) return;

  const isValid = contactFields.map((field) => {
    field.touched = true;
    return validateContactField(field, true);
  }).every(Boolean);
  if (!isValid) {
    setMessageStatus("Please correct the highlighted fields.", "error");
    messageForm.querySelector('[aria-invalid="true"]')?.focus();
    return;
  }

  isSubmittingMessage = true;
  const formData = new FormData(messageForm);
  sendMessageButton.disabled = true;
  clearMessageFormButton.disabled = true;
  messageSpinner.hidden = false;
  sendMessageLabel.textContent = "Sending...";
  messageForm.setAttribute("aria-busy", "true");
  setMessageStatus("Sending your message securely...", "loading");

  try {
    const result = await requestPortfolioApi("messages", {
      method: "POST",
      body: JSON.stringify({
        name: formData.get("name"),
        email: formData.get("email"),
        subject: formData.get("subject"),
        message: formData.get("message"),
        website: formData.get("website")
      })
    });
    if (result.saved !== true) {
      throw new Error(result.message || "Your message could not be saved. Please try again later.");
    }
    messageForm.reset();
    contactFields.forEach((field) => {
      field.touched = false;
      field.error.textContent = "";
      field.input.setAttribute("aria-invalid", "false");
    });
    setMessageStatus(result.message || "✓ Message submitted successfully!", "success");
  } catch (error) {
    setMessageStatus(error.message, "error");
  } finally {
    isSubmittingMessage = false;
    sendMessageButton.disabled = false;
    clearMessageFormButton.disabled = false;
    messageSpinner.hidden = true;
    sendMessageLabel.textContent = "Send Message";
    messageForm.setAttribute("aria-busy", "false");
  }
});

clearMessageFormButton.addEventListener("click", () => {
  messageForm.reset();
  contactFields.forEach((field) => {
    field.touched = false;
    field.error.textContent = "";
    field.input.setAttribute("aria-invalid", "false");
  });
  messageForm.setAttribute("aria-busy", "false");
  setMessageStatus("");
  contactFields[0].input.focus();
});

function setQrMessage(message, isError = false) {
  qrValidation.textContent = message;
  qrValidation.classList.toggle("is-error", isError);
}

function validateQrContent(rawValue) {
  const input = rawValue.trim();
  if (!input) return { error: "Enter a website URL or text to generate a QR code." };

  let value = input;
  const isHttpUrl = /^https?:\/\//i.test(value);
  const isWebAddress = /^www\./i.test(value)
    || /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)+(?:[:/?#].*)?$/i.test(value);

  if (isWebAddress && !isHttpUrl) value = `https://${value}`;
  if (/^https?:\/\//i.test(value)) {
    try {
      const url = new URL(value);
      if (!url.hostname || !["http:", "https:"].includes(url.protocol)) {
        return { error: "Enter a valid website URL or plain text." };
      }
      value = url.toString();
    } catch {
      return { error: "That URL is not valid. Check it or enter it as plain text." };
    }
  }

  if (new TextEncoder().encode(value).length > MAX_QR_BYTES) {
    return { error: `Keep the content under ${MAX_QR_BYTES} UTF-8 bytes to fit in a QR code.` };
  }
  return { value };
}

function setQrActionsEnabled(enabled) {
  qrActionButtons.forEach((button) => {
    button.disabled = !enabled;
  });
}

async function generateQr(rawValue) {
  const result = validateQrContent(rawValue);
  qrInput.setAttribute("aria-invalid", String(Boolean(result.error)));
  if (result.error) {
    generatedQrText = "";
    qrGeneratorOutput.hidden = true;
    setQrActionsEnabled(false);
    setQrMessage(result.error, true);
    return;
  }

  generateQrButton.disabled = true;
  setQrMessage("Generating your QR code...");
  try {
    await window.portfolioQrCode.render(qrCanvas, result.value);
    generatedQrText = result.value;
    qrInput.value = result.value;
    qrContent.textContent = result.value;
    qrGeneratorOutput.hidden = false;
    setQrActionsEnabled(true);
    setQrMessage("QR code ready.");
  } catch (error) {
    generatedQrText = "";
    qrGeneratorOutput.hidden = true;
    setQrActionsEnabled(false);
    const message = /length|overflow/i.test(error.message || "")
      ? "That content is too long to encode. Shorten it and try again."
      : "Could not generate the QR code. Check your input and try again.";
    setQrMessage(message, true);
  } finally {
    generateQrButton.disabled = false;
  }
}

qrGeneratorForm.addEventListener("submit", (event) => {
  event.preventDefault();
  generateQr(qrInput.value);
});

qrInput.addEventListener("input", () => {
  qrGeneratorOutput.hidden = true;
  generatedQrText = "";
  setQrActionsEnabled(false);
  qrInput.setAttribute("aria-invalid", "false");
  setQrMessage("Generate a new QR code when your text is ready.");
});

async function copyTextToClipboard(text) {
  if (navigator.clipboard && window.isSecureContext) {
    await navigator.clipboard.writeText(text);
    return;
  }

  const temporaryInput = document.createElement("textarea");
  temporaryInput.value = text;
  temporaryInput.setAttribute("readonly", "");
  temporaryInput.style.position = "fixed";
  temporaryInput.style.opacity = "0";
  document.body.append(temporaryInput);
  let copied = false;
  try {
    temporaryInput.select();
    copied = typeof document.execCommand === "function" && document.execCommand("copy");
  } finally {
    temporaryInput.remove();
  }
  if (!copied) throw new Error("Copy is not supported here. Select and copy the QR content manually.");
}

function dataUrlToPngFile(dataUrl) {
  const base64 = dataUrl.split(",")[1];
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index);
  }
  return new File([bytes], "qr-code.png", { type: "image/png" });
}

qrActionButtons[0].addEventListener("click", async () => {
  try {
    if (typeof navigator.share === "function") {
      const shareData = { title: "QR Code", text: generatedQrText };
      if (typeof navigator.canShare === "function" && typeof File === "function") {
        const png = await window.portfolioQrCode.toPngDataUrl(generatedQrText);
        const file = dataUrlToPngFile(png);
        if (navigator.canShare({ files: [file] })) shareData.files = [file];
      }
      await navigator.share(shareData);
      setQrMessage("QR code shared.");
    } else {
      await copyTextToClipboard(generatedQrText);
      setQrMessage("Web Share is not supported here, so the QR content was copied instead.");
    }
  } catch (error) {
    setQrMessage(error.name === "AbortError" ? "Sharing was cancelled." : error.message, error.name !== "AbortError");
  }
});

qrActionButtons[1].addEventListener("click", async () => {
  try {
    const link = document.createElement("a");
    link.href = await window.portfolioQrCode.toPngDataUrl(generatedQrText);
    link.download = "qr-code.png";
    document.body.append(link);
    link.click();
    link.remove();
    setQrMessage("PNG downloaded.");
  } catch {
    setQrMessage("The PNG could not be created. Try generating the QR code again.", true);
  }
});

qrActionButtons[2].addEventListener("click", async () => {
  try {
    await copyTextToClipboard(generatedQrText);
    setQrMessage("QR content copied to clipboard.");
  } catch (error) {
    setQrMessage(error.message, true);
  }
});

qrActionButtons[3].addEventListener("click", () => {
  setQrMessage("Print dialog opened.");
  window.print();
});

qrActionButtons[4].addEventListener("click", () => {
  qrInput.value = "";
  qrCanvas.getContext("2d").clearRect(0, 0, qrCanvas.width, qrCanvas.height);
  qrGeneratorOutput.hidden = true;
  generatedQrText = "";
  setQrActionsEnabled(false);
  qrInput.setAttribute("aria-invalid", "false");
  setQrMessage("QR code cleared. Enter a link or text to create another.");
});

generateQr(DEFAULT_QR_TEXT);

function closeNavigation() {
  navToggle.setAttribute("aria-expanded", "false");
  navToggle.setAttribute("aria-label", "Open navigation");
  primaryNav.classList.remove("is-open");
}

navToggle.addEventListener("click", () => {
  const isExpanded = navToggle.getAttribute("aria-expanded") === "true";
  navToggle.setAttribute("aria-expanded", String(!isExpanded));
  navToggle.setAttribute("aria-label", isExpanded ? "Open navigation" : "Close navigation");
  primaryNav.classList.toggle("is-open", !isExpanded);
});

primaryNav.querySelectorAll("a").forEach((link) => {
  link.addEventListener("click", closeNavigation);
});

document.addEventListener("keydown", (event) => {
  if (event.key === "Escape") closeNavigation();
});

function updateThemeButton() {
  const isDark = document.body.classList.contains("alt-theme");
  themeButton.setAttribute("aria-pressed", String(isDark));
  themeButton.setAttribute("aria-label", `Switch to ${isDark ? "light" : "dark"} theme`);
  document.querySelector('meta[name="theme-color"]').content = isDark ? "#0d1b2d" : "#0B1F3A";
}

themeButton.addEventListener("click", () => {
  document.body.classList.toggle("alt-theme");
  updateThemeButton();
});
updateThemeButton();

document.querySelector("#copyrightYear").textContent = String(new Date().getFullYear());
