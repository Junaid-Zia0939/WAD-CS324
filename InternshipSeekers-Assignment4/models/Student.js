const mongoose = require('mongoose');

const studentSchema = new mongoose.Schema({
  fullName: { type: String, trim: true, maxlength: 120, default: '' },
  email: { type: String, required: true, unique: true, lowercase: true, trim: true, maxlength: 254 },
  passwordHash: { type: String, required: true, select: false },
  credentialVersion: { type: Number, default: 0 },
  role: { type: String, enum: ['student'], default: 'student', required: true },
  firstName: { type: String, trim: true, maxlength: 40, default: '' },
  lastName: { type: String, trim: true, maxlength: 40, default: '' },
  university: { type: String, trim: true, maxlength: 160, default: '' },
  degree: { type: String, trim: true, maxlength: 120, default: '' },
  semester: { type: Number, min: 1, max: 8, default: null },
  cgpa: { type: Number, min: 0, max: 4, default: null },
  graduationMonth: { type: String, match: /^$|^\d{4}-(0[1-9]|1[0-2])$/, default: '' },
  skills: [{
    category: { type: String, trim: true, maxlength: 40, default: '' },
    name: { type: String, trim: true, maxlength: 50, required: true },
    level: { type: Number, min: 1, max: 3, default: 1 }
  }],
  experience: { type: String, trim: true, maxlength: 1000, default: '' },
  preferredRoles: { type: [String], default: [] },
  preferredLocation: { type: String, trim: true, maxlength: 100, default: '' },
  preferredWorkMode: { type: String, enum: ['', 'Remote', 'Hybrid', 'On-site'], default: '' },
  minimumMonthlyStipend: { type: Number, min: 0, default: null },
  maximumCommuteKm: { type: Number, min: 0, default: null },
  availableFrom: { type: String, match: /^$|^\d{4}-(0[1-9]|1[0-2])$/, default: '' },
  location: { type: String, trim: true, maxlength: 120, default: '' },
  linkedinUrl: { type: String, trim: true, maxlength: 300, default: '' },
  githubUrl: { type: String, trim: true, maxlength: 300, default: '' },
  portfolioUrl: { type: String, trim: true, maxlength: 500, default: '' },
  resumeName: { type: String, trim: true, maxlength: 255, default: '' },
  isActive: { type: Boolean, default: true }
}, { timestamps: true });

module.exports = mongoose.models.Student || mongoose.model('Student', studentSchema);
