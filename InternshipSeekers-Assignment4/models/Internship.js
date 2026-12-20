const mongoose = require('mongoose');

const internshipSchema = new mongoose.Schema({
  companyId: { type: mongoose.Schema.Types.ObjectId, ref: 'Company', required: true, index: true },
  title: { type: String, required: true, trim: true, maxlength: 180 },
  category: { type: String, trim: true, maxlength: 60, default: '' },
  source: { type: String, enum: ['employer_post', 'ai_scraped', 'serpapi'], required: true, default: 'employer_post' },
  isFeatured: { type: Boolean, default: false, index: true },
  adStatus: { type: String, enum: ['none', 'pending', 'approved', 'rejected'], default: 'none', index: true },
  adPaymentReference: { type: String, trim: true, maxlength: 160, default: '' },
  adPaymentReceipt: {
    data: { type: Buffer, default: undefined },
    mimeType: { type: String, enum: ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'], default: undefined },
    originalName: { type: String, trim: true, maxlength: 180, default: '' },
    uploadedAt: { type: Date, default: null }
  },
  adDurationDays: { type: Number, enum: [7, 14, 30], default: null },
  adPrice: { type: Number, min: 0, default: null },
  adCurrency: { type: String, enum: ['PKR'], default: 'PKR' },
  adExpiresAt: { type: Date, default: null, index: true },
  adRequestedAt: { type: Date, default: null },
  adRejectionReason: { type: String, trim: true, maxlength: 1000, default: '' },
  adReviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'Admin', default: null },
  adReviewedAt: { type: Date, default: null },
  sourceId: { type: String, trim: true, maxlength: 500, default: undefined },
  contentHash: { type: String, trim: true, maxlength: 64, default: '' },
  isMatched: { type: Boolean, default: false, index: true },
  lastSeenAt: { type: Date, default: null },
  sourceUrl: { type: String, trim: true, maxlength: 2000, default: '' },
  imageUrl: { type: String, trim: true, maxlength: 2000, default: '' },
  description: { type: String, required: true, trim: true, maxlength: 12000 },
  requiredSkills: { type: [String], default: [] },
  requiredSkillLevel: { type: Number, min: 1, max: 3, default: 1 },
  degreeKeywords: { type: [String], default: [] },
  minSemester: { type: Number, min: 1, max: 8, default: 1 },
  maxSemester: { type: Number, min: 1, max: 8, default: 8 },
  minimumCgpa: { type: Number, min: 0, max: 4, default: null },
  location: { type: String, trim: true, maxlength: 160, default: '' },
  workMode: { type: String, enum: ['Remote', 'Hybrid', 'On-site'], default: 'On-site' },
  duration: { type: String, trim: true, maxlength: 80, default: '' },
  stipend: { type: Number, min: 0, default: null },
  compensationText: { type: String, trim: true, maxlength: 100, default: '' },
  startMonth: { type: String, match: /^$|^\d{4}-(0[1-9]|1[0-2])$/, default: '' },
  endMonth: { type: String, match: /^$|^\d{4}-(0[1-9]|1[0-2])$/, default: '' },
  startDate: { type: Date, default: null },
  endDate: { type: Date, default: null },
  experienceKeywords: { type: String, trim: true, maxlength: 500, default: '' },
  deadline: { type: Date, default: null },
  isActive: { type: Boolean, default: true }
}, { timestamps: true });

internshipSchema.pre('validate', function validateEligibilityRange() {
  if (this.minSemester > this.maxSemester) {
    this.invalidate('maxSemester', 'Maximum semester must be greater than or equal to minimum semester.');
  }
  if (this.startDate && this.endDate && this.endDate < this.startDate) {
    this.invalidate('endDate', 'Internship end date must not be before its start date.');
  }
});

internshipSchema.index({ isActive: 1, createdAt: -1 });
internshipSchema.index({ companyId: 1, source: 1, sourceUrl: 1 });
internshipSchema.index({ companyId: 1, source: 1, sourceId: 1 }, {
  unique: true,
  partialFilterExpression: { source: 'serpapi', sourceId: { $type: 'string' } }
});

module.exports = mongoose.models.Internship || mongoose.model('Internship', internshipSchema);
