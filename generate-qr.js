const fs = require("node:fs/promises");
const path = require("node:path");
const QRCode = require("qrcode");

const websiteUrl = "https://elafabdumrpush.netlify.app/";
const outputPath = path.join(__dirname, "frontend", "assets", "portfolio-qr.svg");

async function generateQr() {
  await fs.mkdir(path.dirname(outputPath), { recursive: true });
  await QRCode.toFile(outputPath, websiteUrl, {
    type: "svg",
    width: 280,
    margin: 4,
    errorCorrectionLevel: "M",
    color: {
      dark: "#07110f",
      light: "#ffffff"
    }
  });
  console.log(`Website QR code saved to ${outputPath}`);
}

generateQr().catch((error) => {
  console.error("Could not generate the website QR code:", error);
  process.exitCode = 1;
});
