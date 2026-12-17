const mongoose = require("mongoose");

const contactMessageSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true, maxlength: 100 },
  email: { type: String, required: true, trim: true, maxlength: 254 },
  subject: { type: String, required: true, trim: true, maxlength: 160 },
  message: { type: String, required: true, trim: true, maxlength: 5000 },
  createdAt: { type: Date, default: Date.now, immutable: true },
  isRead: { type: Boolean, default: false }
}, {
  bufferCommands: false,
  collection: "messages",
  versionKey: false
});

contactMessageSchema.index({ createdAt: -1, _id: -1 });

module.exports = mongoose.models.ContactMessage
  || mongoose.model("ContactMessage", contactMessageSchema);
