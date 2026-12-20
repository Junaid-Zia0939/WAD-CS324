const express = require('express');
const crypto = require('node:crypto');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { rateLimit } = require('express-rate-limit');
const { z } = require('zod');
const connectDB = require('../config/db');
const Student = require('../models/Student');
const Company = require('../models/Company');
const Admin = require('../models/Admin');
const PasswordResetToken = require('../models/PasswordResetToken');
const { verifyToken } = require('../middleware/auth');
const { isEmailConfigured, sendPasswordResetEmail, sendPasswordChangedEmail } = require('../services/email');

const router = express.Router();
const registerSchema = z.discriminatedUnion('role', [
  z.object({
    role: z.literal('student'),
    firstName: z.string().trim().min(1).max(40),
    lastName: z.string().trim().min(1).max(40),
    email: z.string().trim().email().max(254),
    password: z.string().min(8).max(128)
  }),
  z.object({
    role: z.literal('employer'),
    companyName: z.string().trim().min(1).max(160),
    contactFirstName: z.string().trim().min(1).max(40).optional(),
    contactLastName: z.string().trim().min(1).max(40).optional(),
    contactName: z.string().trim().min(1).max(80).optional(),
    industry: z.string().trim().min(1).max(120),
    email: z.string().trim().email().max(254),
    password: z.string().min(8).max(128)
  }).refine((input) => (input.contactFirstName && input.contactLastName) || input.contactName, {
    path: ['contactFirstName'], message: 'Provide the contact person’s first and last name.'
  })
]);
const loginSchema = z.object({
  role: z.enum(['student', 'employer', 'admin']),
  email: z.string().trim().email().max(254),
  password: z.string().min(1).max(128)
});
const passwordRecoveryLimit = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 5,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many password recovery attempts. Please wait and try again.' }
});
const passwordResetLimit = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many reset attempts. Please wait and try again.' }
});

function sessionCookieOptions() {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: 7 * 24 * 60 * 60 * 1000
  };
}

function signSession(account, role) {
  return jwt.sign({ id: String(account._id), role, email: account.email, cv: Number(account.credentialVersion) || 0 }, process.env.JWT_SECRET, { expiresIn: '7d' });
}

function publicStudent(student) {
  return {
    id: String(student._id),
    role: student.role,
    email: student.email,
    firstName: student.firstName,
    lastName: student.lastName,
    fullName: student.fullName
  };
}
function publicAdmin(admin) {
  return { id: String(admin._id), role: 'admin', email: admin.email, fullName: admin.fullName };
}
function accountModel(role) {
  return role === 'student' ? Student : role === 'employer' ? Company : Admin;
}
function accountQuery(role, email) {
  if (role === 'student') return { email, role: 'student', isActive: true };
  if (role === 'employer') return { email, accountType: 'employer', isLoginEnabled: { $ne: false }, isActive: true };
  return { email, isActive: true };
}
function hashResetToken(token) {
  return crypto.createHash('sha256').update(token).digest('hex');
}

router.post('/register', async (request, response, next) => {
  try {
    const input = registerSchema.parse(request.body);
    await connectDB();
    const email = input.email.toLowerCase();
    const passwordHash = await bcrypt.hash(input.password, 10);
    if (input.role === 'student') {
      if (await Student.exists({ email }) || await Admin.exists({ email }) || await Company.exists({ email })) return response.status(409).json({ error: 'An account with this email already exists.' });
      const student = await Student.create({
        firstName: input.firstName,
        lastName: input.lastName,
        fullName: `${input.firstName} ${input.lastName}`,
        email,
        passwordHash,
        role: 'student'
      });
      response.cookie('authToken', signSession(student, 'student'), sessionCookieOptions());
      return response.status(201).json({ message: 'Registration successful', user: publicStudent(student) });
    }

    if (await Company.exists({ email }) || await Student.exists({ email }) || await Admin.exists({ email })) return response.status(409).json({ error: 'An account with this email already exists.' });
    const company = await Company.create({
      companyName: input.companyName,
      contactFirstName: input.contactFirstName || input.contactName.split(/\s+/)[0],
      contactLastName: input.contactLastName || input.contactName.split(/\s+/).slice(1).join(' '),
      contactName: [input.contactFirstName, input.contactLastName].filter(Boolean).join(' ') || input.contactName,
      industry: input.industry,
      email,
      passwordHash
    });
    response.cookie('authToken', signSession(company, 'employer'), sessionCookieOptions());
    return response.status(201).json({
      message: 'Registration successful',
      user: { id: String(company._id), role: 'employer', email: company.email, companyName: company.companyName }
    });
  } catch (error) {
    if (error.name === 'ZodError') return response.status(400).json({ error: 'Please check the registration fields.', details: error.issues });
    if (error.code === 11000) return response.status(409).json({ error: 'An account with this email already exists.' });
    return next(error);
  }
});

router.post('/login', async (request, response, next) => {
  try {
    const input = loginSchema.parse(request.body);
    await connectDB();
    const email = input.email.toLowerCase();
    const Model = input.role === 'employer' ? Company : input.role === 'admin' ? Admin : Student;
    const accountFilter = input.role === 'employer'
      ? { email, isActive: true, isLoginEnabled: { $ne: false }, accountType: { $ne: 'discovered' } }
      : input.role === 'student' ? { email, role: 'student', isActive: true } : { email, isActive: true };
    const account = await Model.findOne(accountFilter).select('+passwordHash');
    const validPassword = account && typeof account.passwordHash === 'string'
      && await bcrypt.compare(input.password, account.passwordHash);
    if (!validPassword) return response.status(401).json({ error: 'Invalid email or password' });

    response.cookie('authToken', signSession(account, input.role), sessionCookieOptions());
    const user = input.role === 'student' ? publicStudent(account)
      : input.role === 'admin' ? publicAdmin(account)
        : { id: String(account._id), role: 'employer', email: account.email, companyName: account.companyName };
    return response.json({ user });
  } catch (error) {
    if (error.name === 'ZodError') return response.status(400).json({ error: 'Please enter a valid email and password.' });
    return next(error);
  }
});

router.post('/change-password', verifyToken, async (request, response, next) => {
  try {
    const input = z.object({
      currentPassword: z.string().min(1).max(128),
      newPassword: z.string().min(8).max(128)
    }).strict().parse(request.body);
    if (input.currentPassword === input.newPassword) return response.status(400).json({ error: 'Choose a password different from your current password.' });
    await connectDB();
    const Model = accountModel(request.user.role);
    const account = await Model.findById(request.user.id).select('+passwordHash');
    if (!account || !account.isActive || typeof account.passwordHash !== 'string') return response.status(401).json({ error: 'Account is unavailable.' });
    if (!await bcrypt.compare(input.currentPassword, account.passwordHash)) return response.status(400).json({ error: 'Current password is incorrect.' });
    account.passwordHash = await bcrypt.hash(input.newPassword, 12);
    account.credentialVersion = (Number(account.credentialVersion) || 0) + 1;
    await account.save();
    await PasswordResetToken.deleteMany({ accountType: request.user.role, accountId: account._id, usedAt: null });
    sendPasswordChangedEmail(account.email).catch(() => console.error('Password-change notification email failed.'));
    return response.json({ success: true, message: 'Password changed successfully.' });
  } catch (error) {
    if (error.name === 'ZodError') return response.status(400).json({ error: 'Provide your current password and a new password of 8–128 characters.' });
    return next(error);
  }
});

router.post('/forgot-password', passwordRecoveryLimit, async (request, response, next) => {
  try {
    const input = z.object({
      role: z.enum(['student', 'employer', 'admin']),
      email: z.string().trim().email().max(254)
    }).strict().parse(request.body);
    if (!isEmailConfigured()) return response.status(503).json({ error: 'Password recovery email is not configured yet. Please contact the site administrator.' });
    await connectDB();
    const email = input.email.toLowerCase();
    const account = await accountModel(input.role).findOne(accountQuery(input.role, email)).select('_id email');
    if (account) {
      const cooldownStart = new Date(Date.now() - 60 * 1000);
      const recentlyIssued = await PasswordResetToken.exists({ accountType: input.role, accountId: account._id, createdAt: { $gte: cooldownStart } });
      if (!recentlyIssued) {
        await PasswordResetToken.deleteMany({ accountType: input.role, accountId: account._id, usedAt: null });
        const rawToken = crypto.randomBytes(32).toString('hex');
        await PasswordResetToken.create({
          accountType: input.role,
          accountId: account._id,
          tokenHash: hashResetToken(rawToken),
          expiresAt: new Date(Date.now() + 30 * 60 * 1000)
        });
        const baseUrl = process.env.APP_BASE_URL.replace(/\/+$/, '');
        const resetUrl = `${baseUrl}/pages/html/reset-password.html#token=${encodeURIComponent(rawToken)}`;
        try {
          await sendPasswordResetEmail(account.email, resetUrl);
        } catch (error) {
          await PasswordResetToken.deleteOne({ tokenHash: hashResetToken(rawToken) });
          console.error('Password reset email delivery failed.');
        }
      }
    }
    return response.json({ message: 'If an active account matches those details, password reset instructions will be sent to its registered email.' });
  } catch (error) {
    if (error.name === 'ZodError') return response.status(400).json({ error: 'Enter a valid account type and email address.' });
    return next(error);
  }
});

router.post('/reset-password', passwordResetLimit, async (request, response, next) => {
  try {
    const input = z.object({
      token: z.string().regex(/^[a-f0-9]{64}$/i),
      newPassword: z.string().min(8).max(128)
    }).strict().parse(request.body);
    await connectDB();
    const tokenHash = hashResetToken(input.token);
    const tokenRecord = await PasswordResetToken.findOneAndUpdate(
      { tokenHash, usedAt: null, expiresAt: { $gt: new Date() } },
      { $set: { usedAt: new Date() } },
      { new: true }
    );
    if (!tokenRecord) return response.status(400).json({ error: 'This reset link is invalid or expired. Request a new one.' });
    const account = await accountModel(tokenRecord.accountType).findOne({ _id: tokenRecord.accountId, isActive: true }).select('+passwordHash email');
    if (!account) return response.status(400).json({ error: 'This reset link is invalid or expired. Request a new one.' });
    account.passwordHash = await bcrypt.hash(input.newPassword, 12);
    account.credentialVersion = (Number(account.credentialVersion) || 0) + 1;
    await account.save();
    await PasswordResetToken.deleteMany({ accountType: tokenRecord.accountType, accountId: tokenRecord.accountId, _id: { $ne: tokenRecord._id } });
    sendPasswordChangedEmail(account.email).catch(() => console.error('Password-reset notification email failed.'));
    return response.json({ success: true, message: 'Password reset successfully. You can now sign in with your new password.' });
  } catch (error) {
    if (error.name === 'ZodError') return response.status(400).json({ error: 'This reset link is invalid or expired, or the new password does not meet the requirements.' });
    return next(error);
  }
});

router.post('/logout', (request, response) => {
  const cookieOptions = { httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', path: '/' };
  response.clearCookie('authToken', cookieOptions);
  response.clearCookie('internshipSeekersToken', cookieOptions);
  return response.status(200).json({ message: 'Logged out' });
});

router.get('/me', verifyToken, async (request, response, next) => {
  try {
    await connectDB();
    const Model = request.user.role === 'employer' ? Company : request.user.role === 'admin' ? Admin : Student;
    const account = await Model.findById(request.user.id);
    if (!account || !account.isActive) return response.status(401).json({ error: 'Account is unavailable.' });
    const user = request.user.role === 'student' ? publicStudent(account)
      : request.user.role === 'admin' ? publicAdmin(account)
        : { id: String(account._id), role: 'employer', email: account.email, companyName: account.companyName };
    return response.status(200).json(user);
  } catch (error) {
    return next(error);
  }
});

module.exports = router;
