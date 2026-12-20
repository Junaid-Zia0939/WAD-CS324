const mongoose = require('mongoose');

// A student submits one application per internship; the employer can update its status.
const applicationSchema = new mongoose.Schema({
  studentId: { type: mongoose.Schema.Types.ObjectId, ref: 'Student', required: true, index: true },
  internshipId: { type: mongoose.Schema.Types.ObjectId, ref: 'Internship', required: true, index: true },
  companyId: { type: mongoose.Schema.Types.ObjectId, ref: 'Company', required: true, index: true },
  status: {
    type: String,
    enum: ['submitted', 'reviewing', 'shortlisted', 'rejected', 'withdrawn'],
    default: 'submitted',
    required: true
  },
  coverNote: { type: String, trim: true, maxlength: 3000, default: '' },
  appliedAt: { type: Date, default: Date.now },
  statusUpdatedAt: { type: Date, default: Date.now }
}, { timestamps: true });

applicationSchema.index({ studentId: 1, internshipId: 1 }, { unique: true });
applicationSchema.index({ companyId: 1, status: 1, appliedAt: -1 });

module.exports = mongoose.models.Application || mongoose.model('Application', applicationSchema);
