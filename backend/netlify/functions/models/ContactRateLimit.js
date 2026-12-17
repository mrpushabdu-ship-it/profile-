const mongoose = require("mongoose");

const contactRateLimitSchema = new mongoose.Schema({
  _id: { type: String, required: true },
  count: { type: Number, required: true, default: 0 },
  expiresAt: { type: Date, required: true }
}, {
  bufferCommands: false,
  collection: "contact_rate_limits",
  versionKey: false
});

contactRateLimitSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

module.exports = mongoose.models.ContactRateLimit
  || mongoose.model("ContactRateLimit", contactRateLimitSchema);
