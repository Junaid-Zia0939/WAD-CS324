const mongoose = require('mongoose');

const savedInternshipSchema = new mongoose.Schema({
  studentId: { type: mongoose.Schema.Types.ObjectId, ref: 'Student', required: true },
  internshipId: { type: mongoose.Schema.Types.ObjectId, ref: 'Internship', required: true },
  savedAt: { type: Date, default: Date.now }
}, { timestamps: true });

savedInternshipSchema.index({ studentId: 1, internshipId: 1 }, { unique: true });

module.exports = mongoose.models.SavedInternship || mongoose.model('SavedInternship', savedInternshipSchema);
