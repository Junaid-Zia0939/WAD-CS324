const express = require('express');
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const { z } = require('zod');
const connectDB = require('../config/db');
const Company = require('../models/Company');
const Student = require('../models/Student');
const Internship = require('../models/Internship');
const ExternalAdvertisement = require('../models/ExternalAdvertisement');
const AdPricing = require('../models/AdPricing');
const Match = require('../models/Match');
const Application = require('../models/Application');
const SavedInternship = require('../models/SavedInternship');
const PasswordResetToken = require('../models/PasswordResetToken');
const { sendPasswordChangedEmail } = require('../services/email');
const TargetUrl = require('../models/TargetUrl');
const { verifyToken, requireRole } = require('../middleware/auth');
const { runCompanyScraper } = require('../services/scraper');
const { getAdvertisementPricing, getAdvertisementPlan } = require('../services/advertising');

const router = express.Router();

router.get('/advertisement-pricing', verifyToken, requireRole(['admin']), async (request, response, next) => {
  try { return response.json(await getAdvertisementPricing()); }
  catch (error) { return next(error); }
});

router.put('/advertisement-pricing', verifyToken, requireRole(['admin']), async (request, response, next) => {
  try {
    const input = z.object({
      rate7Days: z.number().positive().nullable(),
      rate14Days: z.number().positive().nullable(),
      rate30Days: z.number().positive().nullable(),
      contactEmail: z.string().trim().email().max(254).or(z.literal(''))
    }).strict().parse(request.body);
    await connectDB();
    await AdPricing.findOneAndUpdate(
      { key: 'default' },
      { $set: { ...input, updatedBy: request.user.id } },
      { upsert: true, new: true, runValidators: true, setDefaultsOnInsert: true }
    );
    return response.json({ ...(await getAdvertisementPricing()), message: 'Advertisement pricing updated.' });
  } catch (error) {
    if (error.name === 'ZodError') return response.status(400).json({ error: 'Provide positive PKR rates or leave a package blank, and enter a valid contact email.' });
    return next(error);
  }
});
const accountTypeSchema = z.enum(['student', 'employer']);
const targetUrlSchema = z.object({
  url: z.string().trim().url().max(2000),
  companyId: z.string().refine((value) => mongoose.isValidObjectId(value), 'Invalid company id')
}).refine((value) => {
  try { return ['http:', 'https:'].includes(new URL(value.url).protocol); }
  catch (error) { return false; }
}, {
  path: ['url'],
  message: 'Only HTTP and HTTPS URLs are supported.'
});
const externalAdSchema = z.object({
  title: z.string().trim().min(2).max(160),
  advertiserName: z.string().trim().min(2).max(160),
  description: z.string().trim().max(1200).default(''),
  imageUrl: z.string().trim().url().max(2000).optional().or(z.literal('')),
  destinationUrl: z.string().trim().url().max(2000),
  buttonLabel: z.string().trim().min(2).max(40).default('Visit website'),
  startsAt: z.string().regex(/^$|^\d{4}-\d{2}-\d{2}$/).optional().default(''),
  endsAt: z.string().regex(/^$|^\d{4}-\d{2}-\d{2}$/).optional().default('')
}).strict().refine((value) => {
  try {
    const destination = new URL(value.destinationUrl);
    const image = value.imageUrl ? new URL(value.imageUrl) : null;
    return ['http:', 'https:'].includes(destination.protocol) && (!image || ['http:', 'https:'].includes(image.protocol));
  } catch (error) { return false; }
}, { path: ['destinationUrl'], message: 'Use valid HTTP or HTTPS URLs.' }).refine((value) => !value.startsAt || !value.endsAt || value.endsAt >= value.startsAt, {
  path: ['endsAt'], message: 'The end date must be on or after the start date.'
});

router.get('/target-urls', verifyToken, requireRole(['admin']), async (request, response, next) => {
  try {
    await connectDB();
    const targetUrls = await TargetUrl.find().sort({ createdAt: -1 }).populate('companyId', 'companyName email');
    return response.status(200).json({ targetUrls });
  } catch (error) { return next(error); }
});

router.post('/target-urls', verifyToken, requireRole(['admin']), async (request, response, next) => {
  try {
    const input = targetUrlSchema.parse(request.body);
    await connectDB();
    const company = await Company.findById(input.companyId);
    if (!company) return response.status(404).json({ error: 'Company not found.' });
    const targetUrl = await TargetUrl.create({ url: input.url, companyId: company._id, status: 'pending' });
    await targetUrl.populate('companyId', 'companyName email');
    return response.status(201).json({ targetUrl });
  } catch (error) {
    if (error.name === 'ZodError') return response.status(400).json({ error: 'Please provide a valid URL and company.' });
    if (error.code === 11000) return response.status(409).json({ error: 'This URL is already registered for that company.' });
    return next(error);
  }
});

router.post('/scrape', verifyToken, requireRole(['admin']), async (request, response, next) => {
  try {
    const schema = z.object({ targetUrlId: z.string().refine(mongoose.isValidObjectId).optional() }).strict();
    const input = schema.parse(request.body || {});
    const result = await runCompanyScraper({ targetUrlId: input.targetUrlId });
    return response.status(200).json(result);
  } catch (error) {
    if (error.name === 'ZodError') return response.status(400).json({ error: 'Invalid target URL id.' });
    return next(error);
  }
});

router.get('/advertisement-requests', verifyToken, requireRole(['admin']), async (request, response, next) => {
  try {
    const status = request.query.status || 'pending';
    if (!['pending', 'approved', 'rejected', 'all'].includes(status)) {
      return response.status(400).json({ error: 'Status must be pending, approved, rejected, or all.' });
    }
    await connectDB();
    const filter = { isActive: true };
    if (status !== 'all') filter.adStatus = status;
    else filter.adStatus = { $in: ['pending', 'approved', 'rejected'] };
    const internships = await Internship.find(filter).select('-adPaymentReceipt.data').sort({ adRequestedAt: -1, createdAt: -1 }).limit(200)
      .populate('companyId', 'companyName email')
      .populate('adReviewedBy', 'fullName email');
    return response.json({ requests: internships });
  } catch (error) { return next(error); }
});

router.get('/advertisement-requests/:internshipId/receipt', verifyToken, requireRole(['admin']), async (request, response, next) => {
  try {
    const id = z.string().refine(mongoose.isValidObjectId).parse(request.params.internshipId);
    await connectDB();
    const internship = await Internship.findOne({ _id: id, adStatus: { $in: ['pending', 'approved', 'rejected'] } }).select('adPaymentReceipt');
    if (!internship?.adPaymentReceipt?.data?.length) return response.status(404).json({ error: 'Receipt not found.' });
    const receipt = internship.adPaymentReceipt;
    response.set('Content-Type', receipt.mimeType);
    response.set('Content-Disposition', `inline; filename="${String(receipt.originalName || 'payment-receipt').replace(/["\\\\\\r\\n]/g, '_')}"`);
    response.set('Cache-Control', 'private, no-store');
    return response.send(receipt.data);
  } catch (error) {
    if (error.name === 'ZodError') return response.status(400).json({ error: 'Invalid internship id.' });
    return next(error);
  }
});

router.patch('/advertisement-requests/:internshipId/review', verifyToken, requireRole(['admin']), async (request, response, next) => {
  try {
    const id = z.string().refine(mongoose.isValidObjectId).parse(request.params.internshipId);
    const input = z.discriminatedUnion('action', [
      z.object({ action: z.literal('approve'), durationDays: z.number().int().positive().optional() }).strict(),
      z.object({ action: z.literal('reject'), reason: z.string().trim().min(1).max(1000) }).strict()
    ]).parse(request.body);
    await connectDB();
    const internship = await Internship.findOne({ _id: id, isActive: true });
    if (!internship) return response.status(404).json({ error: 'Active internship not found.' });
    const hasStoredPlan = [7, 14, 30].includes(Number(internship.adDurationDays)) && Number.isFinite(Number(internship.adPrice)) && Number(internship.adPrice) > 0;
    const requestedDuration = hasStoredPlan ? Number(internship.adDurationDays) : Number(input.durationDays);
    const selectedPlan = input.action !== 'approve' ? null : hasStoredPlan
      ? { durationDays: requestedDuration, price: Number(internship.adPrice), currency: internship.adCurrency || 'PKR' }
      : requestedDuration ? await getAdvertisementPlan(requestedDuration) : null;
    if (input.action === 'approve' && !selectedPlan) return response.status(400).json({ error: 'Select a currently available advertisement package before approving this request.' });
    if (input.action === 'approve' && !internship.adPaymentReceipt?.data?.length) {
      return response.status(400).json({ error: 'A payment receipt must be uploaded before this request can be approved.' });
    }
    const update = {
      adStatus: input.action === 'approve' ? 'approved' : 'rejected',
      adRejectionReason: input.action === 'reject' ? input.reason : '',
      adReviewedBy: request.user.id,
      adReviewedAt: new Date(),
      isFeatured: input.action === 'approve',
      ...(input.action === 'approve' ? {
        adDurationDays: selectedPlan.durationDays,
        adPrice: selectedPlan.price,
        adCurrency: selectedPlan.currency
      } : {}),
      adExpiresAt: input.action === 'approve'
        ? new Date(Date.now() + Number(selectedPlan.durationDays) * 24 * 60 * 60 * 1000)
        : null
    };
    const reviewedInternship = await Internship.findOneAndUpdate({ _id: id, isActive: true }, { $set: update }, { new: true, runValidators: true });
    if (!reviewedInternship) return response.status(404).json({ error: 'Active internship not found.' });
    return response.json({ internship: reviewedInternship });
  } catch (error) {
    if (error.name === 'ZodError') return response.status(400).json({ error: 'Provide a valid internship id and review action.' });
    return next(error);
  }
});

router.get('/featured-advertisements', verifyToken, requireRole(['admin']), async (request, response, next) => {
  try {
    await connectDB();
    const now = new Date();
    const [internships, externalAdvertisements] = await Promise.all([
      Internship.find({
        isActive: true,
        isFeatured: true,
        adStatus: 'approved',
        $and: [
          { $or: [{ adExpiresAt: null }, { adExpiresAt: { $gte: now } }] },
          { $or: [{ deadline: null }, { deadline: { $gte: now } }] }
        ]
      }).sort({ adRequestedAt: -1 }).populate('companyId', 'companyName email')
        .select('title description location workMode sourceUrl imageUrl adDurationDays adPrice adCurrency adExpiresAt companyId'),
      ExternalAdvertisement.find({
        isActive: true,
        $and: [
          { $or: [{ startsAt: null }, { startsAt: { $lte: now } }] },
          { $or: [{ endsAt: null }, { endsAt: { $gte: now } }] }
        ]
      }).sort({ createdAt: -1 }).limit(300).lean()
    ]);
    return response.json({ internships, externalAdvertisements });
  } catch (error) { return next(error); }
});

router.patch('/advertisements/:internshipId/feature', verifyToken, requireRole(['admin']), async (request, response, next) => {
  try {
    const id = z.string().refine(mongoose.isValidObjectId).parse(request.params.internshipId);
    const input = z.object({ isFeatured: z.boolean() }).strict().parse(request.body);
    await connectDB();
    const current = await Internship.findOne({ _id: id, isActive: true, adStatus: 'approved' });
    if (input.isFeatured && (!current || ![7, 14, 30].includes(Number(current.adDurationDays)))) {
      return response.status(400).json({ error: 'This approved advertisement has no valid duration package.' });
    }
    const update = { isFeatured: input.isFeatured };
    if (input.isFeatured) update.adExpiresAt = new Date(Date.now() + Number(current.adDurationDays) * 24 * 60 * 60 * 1000);
    const internship = current && await Internship.findByIdAndUpdate(id, { $set: update }, { new: true });
    if (!internship) return response.status(404).json({ error: 'Approved advertisement not found.' });
    return response.json({ internship });
  } catch (error) {
    if (error.name === 'ZodError') return response.status(400).json({ error: 'Provide a valid internship id and featured value.' });
    return next(error);
  }
});

router.get('/external-advertisements', verifyToken, requireRole(['admin']), async (request, response, next) => {
  try {
    await connectDB();
    const advertisements = await ExternalAdvertisement.find().sort({ createdAt: -1 }).limit(300).lean();
    return response.json({ advertisements });
  } catch (error) { return next(error); }
});

router.post('/external-advertisements', verifyToken, requireRole(['admin']), async (request, response, next) => {
  try {
    const input = externalAdSchema.parse(request.body);
    await connectDB();
    const advertisement = await ExternalAdvertisement.create({
      ...input,
      imageUrl: input.imageUrl || '',
      startsAt: input.startsAt ? new Date(`${input.startsAt}T00:00:00.000Z`) : null,
      endsAt: input.endsAt ? new Date(`${input.endsAt}T23:59:59.999Z`) : null,
      createdBy: request.user.id,
      isActive: true
    });
    return response.status(201).json({ advertisement, message: 'External advertisement added.' });
  } catch (error) {
    if (error.name === 'ZodError') return response.status(400).json({ error: 'Check the advertisement title, advertiser, dates, and HTTP/HTTPS URLs.' });
    return next(error);
  }
});

router.delete('/external-advertisements/:advertisementId', verifyToken, requireRole(['admin']), async (request, response, next) => {
  try {
    const id = z.string().refine(mongoose.isValidObjectId).parse(request.params.advertisementId);
    await connectDB();
    const advertisement = await ExternalAdvertisement.findByIdAndUpdate(id, { $set: { isActive: false } }, { new: true });
    if (!advertisement) return response.status(404).json({ error: 'External advertisement not found.' });
    return response.json({ success: true, message: 'External advertisement removed from the home page.' });
  } catch (error) {
    if (error.name === 'ZodError') return response.status(400).json({ error: 'Invalid advertisement id.' });
    return next(error);
  }
});

router.get('/accounts', verifyToken, requireRole(['admin']), async (request, response, next) => {
  try {
    const type = accountTypeSchema.or(z.literal('all')).default('all').parse(request.query.type || 'all');
    const search = typeof request.query.search === 'string' ? request.query.search.trim().slice(0, 100) : '';
    const pattern = search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const emailOrName = pattern ? new RegExp(pattern, 'i') : null;
    await connectDB();
    const [students, employers] = await Promise.all([
      type === 'employer' ? [] : Student.find(emailOrName
        ? { role: 'student', $or: [{ email: emailOrName }, { fullName: emailOrName }, { firstName: emailOrName }, { lastName: emailOrName }] }
        : { role: 'student' })
        .select('fullName firstName lastName email university degree semester isActive createdAt')
        .sort({ createdAt: -1 }).limit(250).lean(),
      type === 'student' ? [] : Company.find(emailOrName
        ? { accountType: 'employer', $or: [{ email: emailOrName }, { companyName: emailOrName }, { contactName: emailOrName }] }
        : { accountType: 'employer' })
        .select('companyName contactName industry email location isActive createdAt')
        .sort({ createdAt: -1 }).limit(250).lean()
    ]);
    const accounts = [
      ...students.map((account) => ({ ...account, id: String(account._id), type: 'student', displayName: account.fullName || `${account.firstName} ${account.lastName}`.trim() })),
      ...employers.map((account) => ({ ...account, id: String(account._id), type: 'employer', displayName: account.companyName }))
    ].sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt)).slice(0, 400);
    return response.json({ accounts });
  } catch (error) {
    if (error.name === 'ZodError') return response.status(400).json({ error: 'Account type must be student, employer, or all.' });
    return next(error);
  }
});

router.patch('/accounts/:type/:accountId/password', verifyToken, requireRole(['admin']), async (request, response, next) => {
  try {
    const type = accountTypeSchema.parse(request.params.type);
    const id = z.string().refine(mongoose.isValidObjectId).parse(request.params.accountId);
    const input = z.object({ password: z.string().min(8).max(128) }).strict().parse(request.body);
    await connectDB();
    const passwordHash = await bcrypt.hash(input.password, 12);
    const Account = type === 'student' ? Student : Company;
    const filter = type === 'student' ? { _id: id, role: 'student' } : { _id: id, accountType: 'employer' };
    const account = await Account.findOneAndUpdate(filter, { $set: { passwordHash }, $inc: { credentialVersion: 1 } }, { new: true }).select('email');
    if (!account) return response.status(404).json({ error: 'Account not found.' });
    await PasswordResetToken.deleteMany({ accountType: type, accountId: id, usedAt: null });
    sendPasswordChangedEmail(account.email).catch(() => console.error('Admin password-reset notification email failed.'));
    return response.json({ success: true, message: 'Account password updated.' });
  } catch (error) {
    if (error.name === 'ZodError') return response.status(400).json({ error: 'Choose a student or employer account and provide a password with 8–128 characters.' });
    return next(error);
  }
});

router.delete('/accounts/:type/:accountId', verifyToken, requireRole(['admin']), async (request, response, next) => {
  let session;
  try {
    const type = accountTypeSchema.parse(request.params.type);
    const id = z.string().refine(mongoose.isValidObjectId).parse(request.params.accountId);
    await connectDB();
    session = await mongoose.startSession();
    let accountFound = false;
    await session.withTransaction(async () => {
      if (type === 'student') {
        const student = await Student.findOne({ _id: id, role: 'student' }).select('_id').session(session);
        if (!student) return;
        accountFound = true;
        await Match.deleteMany({ studentId: student._id }, { session });
        await Application.deleteMany({ studentId: student._id }, { session });
        await SavedInternship.deleteMany({ studentId: student._id }, { session });
        await PasswordResetToken.deleteMany({ accountType: 'student', accountId: student._id }, { session });
        await Student.deleteOne({ _id: student._id, role: 'student' }, { session });
        return;
      }

      const employer = await Company.findOne({ _id: id, accountType: 'employer' }).select('_id').session(session);
      if (!employer) return;
      accountFound = true;
      const internships = await Internship.find({ companyId: employer._id }).select('_id').session(session).lean();
      const internshipIds = internships.map((internship) => internship._id);
      await Match.deleteMany({ $or: [{ companyId: employer._id }, { internshipId: { $in: internshipIds } }] }, { session });
      await Application.deleteMany({ $or: [{ companyId: employer._id }, { internshipId: { $in: internshipIds } }] }, { session });
      await SavedInternship.deleteMany({ internshipId: { $in: internshipIds } }, { session });
      await TargetUrl.deleteMany({ companyId: employer._id }, { session });
      await PasswordResetToken.deleteMany({ accountType: 'employer', accountId: employer._id }, { session });
      await Internship.deleteMany({ companyId: employer._id }, { session });
      await Company.deleteOne({ _id: employer._id, accountType: 'employer' }, { session });
    });
    if (!accountFound) return response.status(404).json({ error: `${type === 'student' ? 'Student' : 'Employer'} account not found.` });
    return response.json({ success: true, message: `${type === 'student' ? 'Student account and linked activity' : 'Employer account and linked internships/activity'} deleted.` });
  } catch (error) {
    if (error.name === 'ZodError') return response.status(400).json({ error: 'Choose a student or employer account and provide a valid account id.' });
    return next(error);
  } finally { if (session) await session.endSession(); }
});

module.exports = router;
