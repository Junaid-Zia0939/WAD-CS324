const mongoose = require('mongoose');

const passwordResetTokenSchema = new mongoose.Schema({
  accountType: { type: String, enum: ['student', 'employer', 'admin'], required: true },
  accountId: { type: mongoose.Schema.Types.ObjectId, required: true },
  tokenHash: { type: String, required: true, unique: true, select: false },
  expiresAt: { type: Date, required: true },
  usedAt: { type: Date, default: null }
}, { timestamps: true });

passwordResetTokenSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
passwordResetTokenSchema.index({ accountType: 1, accountId: 1, usedAt: 1 });

module.exports = mongoose.models.PasswordResetToken || mongoose.model('PasswordResetToken', passwordResetTokenSchema);
