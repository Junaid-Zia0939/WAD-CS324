const mongoose = require('mongoose');

const targetUrlSchema = new mongoose.Schema({
  url: { type: String, required: true, trim: true, maxlength: 2000 },
  companyId: { type: mongoose.Schema.Types.ObjectId, ref: 'Company', required: true, index: true },
  status: { type: String, enum: ['pending', 'scraped', 'failed'], default: 'pending', required: true },
  lastChecked: { type: Date, default: null },
  contentHash: { type: String, trim: true, maxlength: 64, default: '' },
  lastError: { type: String, trim: true, maxlength: 500, default: '' },
  lastJobCount: { type: Number, min: 0, default: 0 },
  isActive: { type: Boolean, default: true }
}, { timestamps: true });

targetUrlSchema.index({ url: 1, companyId: 1 }, { unique: true });

module.exports = mongoose.models.TargetUrl || mongoose.model('TargetUrl', targetUrlSchema);
