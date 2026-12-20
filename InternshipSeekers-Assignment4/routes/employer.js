const express = require('express');
const mongoose = require('mongoose');
const { z } = require('zod');
const connectDB = require('../config/db');
const Company = require('../models/Company');
const Internship = require('../models/Internship');
const Match = require('../models/Match');
const SavedInternship = require('../models/SavedInternship');
const Application = require('../models/Application');
const { verifyToken, requireRole } = require('../middleware/auth');
const { queueInternshipRefresh } = require('../services/matchingQueue');
const { getAdvertisementPricing, getAdvertisementPlan } = require('../services/advertising');

const router = express.Router();
const internshipSchema = z.object({
  title: z.string().trim().min(1).max(180),
  description: z.string().trim().min(1).max(12000),
  category: z.string().trim().max(60).optional().default(''),
  requiredSkills: z.array(z.string().trim().min(1).max(60)).min(1).max(30),
  requiredSkillLevel: z.number().int().min(1).max(3).default(1),
  degreeKeywords: z.array(z.string().trim().min(1).max(120)).max(20).default([]),
  minSemester: z.number().int().min(1).max(8).default(1),
  maxSemester: z.number().int().min(1).max(8).default(8),
  minimumCgpa: z.number().min(0).max(4).nullable().optional(),
  location: z.string().trim().min(1).max(160),
  workMode: z.enum(['Remote', 'Hybrid', 'On-site']),
  duration: z.string().trim().min(1).max(80),
  sourceUrl: z.string().trim().url().max(2000).optional().or(z.literal('')),
  imageUrl: z.string().trim().url().max(2000).optional().or(z.literal('')),
  stipend: z.number().min(0).nullable().optional(),
  startMonth: z.string().regex(/^$|^\d{4}-(0[1-9]|1[0-2])$/).optional().default(''),
  endMonth: z.string().regex(/^$|^\d{4}-(0[1-9]|1[0-2])$/).optional().default(''),
  startDate: z.string().regex(/^$|^\d{4}-\d{2}-\d{2}$/).optional().default(''),
  endDate: z.string().regex(/^$|^\d{4}-\d{2}-\d{2}$/).optional().default(''),
  deadline: z.string().regex(/^$|^\d{4}-\d{2}-\d{2}$/).optional().default(''),
  experienceKeywords: z.string().trim().max(500).optional().default('')
}).refine((data) => data.minSemester <= data.maxSemester, { path: ['maxSemester'], message: 'Maximum semester must be at least the minimum semester.' })
  .refine((data) => {
    try { return !data.imageUrl || ['http:', 'https:'].includes(new URL(data.imageUrl).protocol); }
    catch (error) { return false; }
  }, { path: ['imageUrl'], message: 'Use a valid HTTP or HTTPS image URL.' })
  .refine((data) => !data.startDate || !data.endDate || data.endDate >= data.startDate, {
    path: ['endDate'], message: 'Internship end date must be on or after the start date.'
  })
  .refine((data) => [data.startDate, data.endDate].filter(Boolean).every((value) => {
    const parsed = new Date(`${value}T00:00:00.000Z`);
    return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
  }), {
    path: ['startDate'], message: 'Enter valid calendar dates for the internship start and end.'
  });

router.get('/profile', verifyToken, requireRole(['employer']), async (request, response, next) => {
  try {
    await connectDB();
    const company = await Company.findById(request.user.id).select('-passwordHash');
    if (!company) return response.status(404).json({ error: 'Company account not found.' });
    return response.json({ company });
  } catch (error) { return next(error); }
});

router.get('/internships', verifyToken, requireRole(['employer']), async (request, response, next) => {
  try {
    await connectDB();
    const internships = await Internship.find({ companyId: request.user.id, isActive: true }).sort({ createdAt: -1 });
    return response.json({ internships });
  } catch (error) { return next(error); }
});

router.post('/internships', verifyToken, requireRole(['employer']), async (request, response, next) => {
  try {
    const input = internshipSchema.parse(request.body);
    await connectDB();
    const company = await Company.findById(request.user.id);
    if (!company) return response.status(404).json({ error: 'Company account not found.' });
    const internship = await Internship.create({
      ...input,
      companyId: company._id,
      source: 'employer_post',
      adStatus: 'none',
      isFeatured: false,
      sourceUrl: input.sourceUrl || '',
      imageUrl: input.imageUrl || '',
      deadline: input.deadline || null,
      startDate: input.startDate ? new Date(`${input.startDate}T00:00:00.000Z`) : null,
      endDate: input.endDate ? new Date(`${input.endDate}T00:00:00.000Z`) : null,
      startMonth: input.startDate ? input.startDate.slice(0, 7) : input.startMonth,
      endMonth: input.endDate ? input.endDate.slice(0, 7) : input.endMonth,
      compensationText: input.stipend == null ? 'Not specified' : `PKR ${input.stipend.toLocaleString('en-PK')} per month`
    });
    await queueInternshipRefresh(internship._id);
    return response.status(201).json({ internship });
  } catch (error) {
    if (error.name === 'ZodError') return response.status(400).json({ error: 'Please check the internship fields.', details: error.issues });
    return next(error);
  }
});

router.delete('/internships/:internshipId', verifyToken, requireRole(['employer']), async (request, response, next) => {
  try {
    const internshipId = z.string().refine(mongoose.isValidObjectId).parse(request.params.internshipId);
    await connectDB();
    const internship = await Internship.findOneAndUpdate(
      { _id: internshipId, companyId: request.user.id, isActive: true },
      { $set: { isActive: false, isFeatured: false, adExpiresAt: null } },
      { new: true }
    ).select('_id');
    if (!internship) return response.status(404).json({ error: 'Active internship not found for this employer.' });
    await Promise.all([
      Match.deleteMany({ internshipId: internship._id }),
      SavedInternship.deleteMany({ internshipId: internship._id })
    ]);
    return response.json({ success: true, message: 'Internship removed from the site. Existing applications remain in students’ application history.' });
  } catch (error) {
    if (error.name === 'ZodError') return response.status(400).json({ error: 'Invalid internship id.' });
    return next(error);
  }
});

router.get('/applications', verifyToken, requireRole(['employer']), async (request, response, next) => {
  try {
    await connectDB();
    const applications = await Application.find({ companyId: request.user.id }).sort({ appliedAt: -1 })
      .populate('internshipId', 'title duration deadline stipend compensationText')
      .populate('studentId', 'fullName firstName lastName email university degree semester cgpa skills experience graduationMonth linkedinUrl githubUrl portfolioUrl');
    return response.json({ applications });
  } catch (error) { return next(error); }
});

router.patch('/applications/:applicationId/status', verifyToken, requireRole(['employer']), async (request, response, next) => {
  try {
    const applicationId = z.string().refine(mongoose.isValidObjectId).parse(request.params.applicationId);
    const { status } = z.object({ status: z.enum(['reviewing', 'shortlisted', 'rejected']) }).strict().parse(request.body);
    await connectDB();
    const application = await Application.findOneAndUpdate(
      { _id: applicationId, companyId: request.user.id },
      { $set: { status, statusUpdatedAt: new Date() } },
      { new: true, runValidators: true }
    );
    if (!application) return response.status(404).json({ error: 'Application not found for this employer.' });
    return response.json({ application, message: 'Application status updated.' });
  } catch (error) {
    if (error.name === 'ZodError') return response.status(400).json({ error: 'Choose a valid application and status.' });
    return next(error);
  }
});

router.get('/advertisement-plans', verifyToken, requireRole(['employer']), async (request, response, next) => {
  try { return response.json(await getAdvertisementPricing()); }
  catch (error) { return next(error); }
});

router.post('/internships/:internshipId/advertise', verifyToken, requireRole(['employer']), async (request, response, next) => {
  try {
    const id = z.string().refine(mongoose.isValidObjectId).parse(request.params.internshipId);
    const input = z.object({
      paymentReference: z.string().trim().min(3).max(160),
      durationDays: z.number().int().positive(),
      receipt: z.object({
        fileName: z.string().trim().min(1).max(180),
        mimeType: z.enum(['image/jpeg', 'image/png', 'image/webp', 'application/pdf']),
        data: z.string().min(1).max(2800000)
      }).strict()
    }).strict().parse(request.body);
    const receiptBuffer = Buffer.from(input.receipt.data, 'base64');
    const hasValidSignature = input.receipt.mimeType === 'image/jpeg' ? receiptBuffer.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]))
      : input.receipt.mimeType === 'image/png' ? receiptBuffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))
        : input.receipt.mimeType === 'image/webp' ? receiptBuffer.toString('ascii', 0, 4) === 'RIFF' && receiptBuffer.toString('ascii', 8, 12) === 'WEBP'
          : receiptBuffer.toString('ascii', 0, 5) === '%PDF-';
    if (receiptBuffer.length > 2 * 1024 * 1024 || !hasValidSignature) {
      return response.status(400).json({ error: 'Upload a valid JPEG, PNG, WebP, or PDF receipt up to 2 MB.' });
    }
    const plan = await getAdvertisementPlan(input.durationDays);
    if (!plan) return response.status(400).json({ error: 'That advertisement duration is unavailable. Contact InternshipSeekers for a custom duration or configured rates.' });
    await connectDB();
    const internship = await Internship.findOneAndUpdate(
      { _id: id, companyId: request.user.id, isActive: true, adStatus: { $ne: 'pending' } },
      { $set: {
        adStatus: 'pending',
        adPaymentReference: input.paymentReference,
        adPaymentReceipt: {
          data: receiptBuffer,
          mimeType: input.receipt.mimeType,
          originalName: input.receipt.fileName.replace(/[\\/\\\\\x00-\x1f]/g, '_'),
          uploadedAt: new Date()
        },
        adDurationDays: plan.durationDays,
        adPrice: plan.price,
        adCurrency: plan.currency,
        adRequestedAt: new Date(),
        adRejectionReason: '',
        adReviewedBy: null,
        adReviewedAt: null,
        isFeatured: false
      } },
      { new: true, runValidators: true }
    );
    if (!internship) return response.status(404).json({ error: 'Internship not found or an advertisement request is already pending.' });
    return response.status(202).json({ internship, message: 'Advertisement request sent for admin review.' });
  } catch (error) {
    if (error.name === 'ZodError') return response.status(400).json({ error: 'Provide a valid internship id, payment reference, and receipt file.' });
    return next(error);
  }
});

router.get('/matches', verifyToken, requireRole(['employer']), async (request, response, next) => {
  try {
    await connectDB();
    const matches = await Match.find({ companyId: request.user.id, matchScore: { $gt: 75 } })
      .sort({ matchScore: -1 })
      .populate('studentId','fullName email university degree semester cgpa skills experience graduationMonth linkedinUrl githubUrl portfolioUrl')
      .populate({ path: 'internshipId', match: { isActive: true }, select: 'title' });
    return response.json({ matches: matches.filter((match) => match.internshipId) });
  } catch (error) { return next(error); }
});

module.exports = router;
