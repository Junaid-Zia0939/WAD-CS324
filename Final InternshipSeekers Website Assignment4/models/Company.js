const mongoose = require('mongoose');

const companySchema = new mongoose.Schema({
  companyName: { type: String, required: true, trim: true, maxlength: 160 },
  email: { type: String, required: true, unique: true, lowercase: true, trim: true, maxlength: 254 },
  passwordHash: { type: String, select: false },
  credentialVersion: { type: Number, default: 0 },
  accountType: { type: String, enum: ['employer', 'discovered'], default: 'employer', index: true },
  isLoginEnabled: { type: Boolean, default: true },
  discoveryKey: { type: String, trim: true, default: undefined },
  contactName: { type: String, trim: true, maxlength: 80, default: '' },
  contactFirstName: { type: String, trim: true, maxlength: 40, default: '' },
  contactLastName: { type: String, trim: true, maxlength: 40, default: '' },
  industry: { type: String, trim: true, maxlength: 120, default: '' },
  location: { type: String, trim: true, maxlength: 120, default: '' },
  websiteUrl: { type: String, trim: true, maxlength: 500, default: '' },
  lastScrapedAt: { type: Date, default: null },
  scrapedOverview: { type: String, trim: true, maxlength: 10000, default: '' },
  isActive: { type: Boolean, default: true }
}, { timestamps: true });

companySchema.index({ discoveryKey: 1 }, { unique: true, sparse: true });

module.exports = mongoose.models.Company || mongoose.model('Company', companySchema);
