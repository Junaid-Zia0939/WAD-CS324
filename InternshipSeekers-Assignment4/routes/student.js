const express = require('express');
const { z } = require('zod');
const connectDB = require('../config/db');
const Student = require('../models/Student');
const Match = require('../models/Match');
const Internship = require('../models/Internship');
const Company = require('../models/Company');
const Application = require('../models/Application');
const SavedInternship = require('../models/SavedInternship');
const { verifyToken, requireRole } = require('../middleware/auth');
const { queueStudentRefresh } = require('../services/matchingQueue');

const router = express.Router();
const monthSchema = z.string().regex(/^$|^\d{4}-(0[1-9]|1[0-2])$/);
const profileSchema = z.object({
  firstName: z.string().trim().min(1).max(40),
  lastName: z.string().trim().min(1).max(40),
  university: z.string().trim().min(1).max(160),
  degree: z.string().trim().min(1).max(120),
  semester: z.number().int().min(1).max(8),
  cgpa: z.number().min(0).max(4).nullable().optional(),
  graduationMonth: monthSchema.optional().default(''),
  skills: z.array(z.object({
    category: z.string().trim().max(40).optional().default(''),
    name: z.string().trim().min(1).max(50),
    level: z.number().int().min(1).max(3)
  })).max(40).default([]),
  experience: z.string().trim().max(1000).optional().default(''),
  preferredRoles: z.array(z.string().trim().min(1).max(80)).max(20).default([]),
  preferredLocation: z.string().trim().max(100).optional().default(''),
  preferredWorkMode: z.enum(['', 'Remote', 'Hybrid', 'On-site']).optional().default(''),
  minimumMonthlyStipend: z.number().min(0).nullable().optional(),
  availableFrom: monthSchema.optional().default(''),
  linkedinUrl: z.string().trim().max(300).optional().default(''),
  githubUrl: z.string().trim().max(300).optional().default(''),
  portfolioUrl: z.string().trim().max(500).optional().default(''),
  resumeName: z.string().trim().max(255).optional().default('')
});

router.get('/profile', verifyToken, requireRole(['student']), async (request, response, next) => {
  try {
    await connectDB();
    const student = await Student.findById(request.user.id);
    if (!student) return response.status(404).json({ error: 'Student account not found.' });
    return response.json({ profile: student });
  } catch (error) {
    return next(error);
  }
});

router.put('/profile', verifyToken, requireRole(['student']), async (request, response, next) => {
  try {
    const input = profileSchema.parse(request.body);
    await connectDB();
    const student = await Student.findByIdAndUpdate(request.user.id, {
      $set: {
        ...input,
        fullName: `${input.firstName} ${input.lastName}`
      }
    }, { new: true, runValidators: true });
    if (!student) return response.status(404).json({ error: 'Student account not found.' });
    await queueStudentRefresh(student._id);
    return response.json({ profile: student });
  } catch (error) {
    if (error.name === 'ZodError') return response.status(400).json({ error: 'Please check the profile fields.', details: error.issues });
    return next(error);
  }
});

router.get('/matches', verifyToken, requireRole(['student']), async (request, response, next) => {
  try {
    await connectDB();
    const matches = await Match.find({ studentId: request.user.id, matchScore: { $gt: 75 } })
      .sort({ matchScore: -1 })
      .populate({ path: 'internshipId', match: { isActive: true }, populate: { path: 'companyId', select: 'companyName industry accountType isActive' } });
    const visibleMatches = matches.filter((match) => match.internshipId).map((match) => {
      const result = match.toObject();
      result.internshipId.hasRegisteredEmployer = result.internshipId.companyId?.accountType === 'employer'
        && result.internshipId.companyId?.isActive !== false;
      if (result.internshipId.companyId) {
        delete result.internshipId.companyId.accountType;
        delete result.internshipId.companyId.isActive;
      }
      return result;
    });
    // Older scraper runs may have created separate Internship documents for the
    // same source listing. Return only the highest-scoring instance per listing.
    const seenListings = new Set();
    const uniqueMatches = visibleMatches.filter((match) => {
      const job = match.internshipId;
      let listingKey = '';
      try {
        const sourceUrl = new URL(job.sourceUrl || '');
        if (['http:', 'https:'].includes(sourceUrl.protocol)) {
          sourceUrl.hash = '';
          for (const parameter of [...sourceUrl.searchParams.keys()]) {
            if (/^(utm_.+|ref|source|tracking)$/i.test(parameter)) sourceUrl.searchParams.delete(parameter);
          }
          listingKey = `url:${sourceUrl.href.toLowerCase().replace(/\/$/, '')}`;
        }
      } catch (error) { /* Fall back to the normalized title and employer. */ }
      if (!listingKey) {
        const title = String(job.title || '').trim().toLowerCase().replace(/\s+/g, ' ');
        const company = String(job.companyId?.companyName || '').trim().toLowerCase().replace(/\s+/g, ' ');
        listingKey = `title:${company}:${title}`;
      }
      if (seenListings.has(listingKey)) return false;
      seenListings.add(listingKey);
      return true;
    });
    return response.json({ matches: uniqueMatches });
  } catch (error) { return next(error); }
});

router.get('/applications', verifyToken, requireRole(['student']), async (request, response, next) => {
  try {
    await connectDB();
    const applications = await Application.find({ studentId: request.user.id }).sort({ appliedAt: -1 }).populate('internshipId', 'title').populate('companyId', 'companyName');
    return response.json({ applications });
  } catch (error) { return next(error); }
});

router.post('/applications', verifyToken, requireRole(['student']), async (request, response, next) => {
  try {
    const { internshipId, coverNote } = z.object({
      internshipId: z.string().regex(/^[a-f\d]{24}$/i),
      coverNote: z.string().trim().max(3000).default('')
    }).strict().parse(request.body || {});
    await connectDB();
    const internship = await Internship.findOne({
      _id: internshipId,
      isActive: true,
      $or: [{ deadline: null }, { deadline: { $gte: new Date() } }]
    });
    if (!internship) return response.status(404).json({ error: 'Internship not found or no longer active.' });
    const registeredEmployer = await Company.exists({ _id: internship.companyId, accountType: 'employer', isActive: true });
    if (!registeredEmployer) {
      return response.status(403).json({ error: 'Profile applications are available only for internships posted by a registered employer. Use the internship website to apply.' });
    }
    const application = await Application.findOneAndUpdate(
      { studentId: request.user.id, internshipId },
      { $setOnInsert: { companyId: internship.companyId, coverNote, status: 'submitted', appliedAt: new Date() } },
      { new: true, upsert: true, runValidators: true }
    );
    return response.status(201).json({ application });
  } catch (error) {
    if (error.name === 'ZodError') return response.status(400).json({ error: 'A valid internship and application note are required.' });
    if (error.code === 11000) return response.status(409).json({ error: 'You have already applied to this internship.' });
    return next(error);
  }
});

router.get('/saved', verifyToken, requireRole(['student']), async (request, response, next) => {
  try {
    await connectDB();
    const saved = await SavedInternship.find({ studentId: request.user.id }).sort({ savedAt: -1 }).populate({ path: 'internshipId', populate: { path: 'companyId', select: 'companyName' } });
    return response.json({ saved: saved.filter((entry) => entry.internshipId) });
  } catch (error) { return next(error); }
});

router.post('/saved/:internshipId', verifyToken, requireRole(['student']), async (request, response, next) => {
  try {
    await connectDB();
    const internship = await Internship.findOne({ _id: request.params.internshipId, isActive: true });
    if (!internship) return response.status(404).json({ error: 'Internship not found or no longer active.' });
    const saved = await SavedInternship.findOneAndUpdate(
      { studentId: request.user.id, internshipId: internship._id },
      { $setOnInsert: { savedAt: new Date() } },
      { new: true, upsert: true }
    );
    return response.status(201).json({ saved });
  } catch (error) { return next(error); }
});

router.delete('/saved/:internshipId', verifyToken, requireRole(['student']), async (request, response, next) => {
  try {
    await connectDB();
    await SavedInternship.deleteOne({ studentId: request.user.id, internshipId: request.params.internshipId });
    return response.json({ success: true });
  } catch (error) { return next(error); }
});

module.exports = router;
