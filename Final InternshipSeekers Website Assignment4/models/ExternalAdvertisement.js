const mongoose = require('mongoose');

const externalAdvertisementSchema = new mongoose.Schema({
  title: { type: String, required: true, trim: true, maxlength: 160 },
  advertiserName: { type: String, required: true, trim: true, maxlength: 160 },
  description: { type: String, trim: true, maxlength: 1200, default: '' },
  imageUrl: { type: String, trim: true, maxlength: 2000, default: '' },
  destinationUrl: { type: String, required: true, trim: true, maxlength: 2000 },
  buttonLabel: { type: String, trim: true, maxlength: 40, default: 'Visit website' },
  startsAt: { type: Date, default: null },
  endsAt: { type: Date, default: null },
  isActive: { type: Boolean, default: true, index: true },
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'Admin', required: true }
}, { timestamps: true });

externalAdvertisementSchema.index({ isActive: 1, startsAt: 1, endsAt: 1, createdAt: -1 });

module.exports = mongoose.models.ExternalAdvertisement || mongoose.model('ExternalAdvertisement', externalAdvertisementSchema);
