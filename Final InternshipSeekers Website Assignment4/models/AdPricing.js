const mongoose = require('mongoose');

const adPricingSchema = new mongoose.Schema({
  key: { type: String, default: 'default', unique: true, immutable: true },
  rate7Days: { type: Number, min: 0, default: null },
  rate14Days: { type: Number, min: 0, default: null },
  rate30Days: { type: Number, min: 0, default: null },
  contactEmail: { type: String, trim: true, lowercase: true, maxlength: 254, default: '' },
  updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'Admin', default: null }
}, { timestamps: true });

module.exports = mongoose.models.AdPricing || mongoose.model('AdPricing', adPricingSchema);
