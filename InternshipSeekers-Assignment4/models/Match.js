const mongoose = require('mongoose');

const matchSchema = new mongoose.Schema({
  studentId: { type: mongoose.Schema.Types.ObjectId, ref: 'Student', required: true },
  internshipId: { type: mongoose.Schema.Types.ObjectId, ref: 'Internship', required: true },
  companyId: { type: mongoose.Schema.Types.ObjectId, ref: 'Company', required: true },
  matchScore: { type: Number, required: true, min: 0, max: 100 },
  matchReason: { type: String, trim: true, maxlength: 2000, default: '' },
  matchedAt: { type: Date, default: Date.now }
}, { timestamps: true });

// One current score per student and internship, updated by nightly matching.
matchSchema.index({ studentId: 1, internshipId: 1 }, { unique: true });
matchSchema.index({ studentId: 1, matchScore: -1 });
matchSchema.index({ companyId: 1, matchScore: -1 });

module.exports = mongoose.models.Match || mongoose.model('Match', matchSchema);
