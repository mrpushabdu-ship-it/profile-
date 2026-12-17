import QRCode from "qrcode";

const colors = {
  dark: "#07110f",
  light: "#ffffff"
};

window.portfolioQrCode = {
  render(canvas, text) {
    return QRCode.toCanvas(canvas, text, {
      errorCorrectionLevel: "M",
      margin: 4,
      width: 280,
      color: colors
    });
  },
  toPngDataUrl(text) {
    return QRCode.toDataURL(text, {
      errorCorrectionLevel: "M",
      margin: 4,
      width: 1024,
      color: colors,
      type: "image/png"
    });
  }
};
