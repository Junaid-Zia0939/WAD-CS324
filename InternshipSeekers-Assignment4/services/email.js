const nodemailer = require('nodemailer');

let cachedTransporter = null;

function isEmailConfigured() {
  if (!process.env.SMTP_HOST || !process.env.SMTP_USER || !process.env.SMTP_PASS || !process.env.MAIL_FROM || !process.env.APP_BASE_URL) return false;
  try {
    const baseUrl = new URL(process.env.APP_BASE_URL);
    return ['http:', 'https:'].includes(baseUrl.protocol);
  } catch (error) { return false; }
}

function getTransporter() {
  if (!isEmailConfigured()) throw new Error('Password recovery email is not configured.');
  if (!cachedTransporter) {
    cachedTransporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: Number(process.env.SMTP_PORT) || 587,
      secure: String(process.env.SMTP_SECURE || '').toLowerCase() === 'true',
      auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS }
    });
  }
  return cachedTransporter;
}

async function sendPasswordResetEmail(email, resetUrl) {
  await getTransporter().sendMail({
    from: process.env.MAIL_FROM,
    to: email,
    subject: 'Reset your InternshipSeekers password',
    text: `Use this one-time link to reset your InternshipSeekers password. It expires in 30 minutes. If you did not request this, ignore this email.\n\n${resetUrl}`,
    html: `<p>Use this one-time link to reset your InternshipSeekers password. It expires in 30 minutes.</p><p><a href="${resetUrl}">Reset password</a></p><p>If you did not request this, ignore this email.</p>`
  });
}

async function sendPasswordChangedEmail(email) {
  await getTransporter().sendMail({
    from: process.env.MAIL_FROM,
    to: email,
    subject: 'Your InternshipSeekers password was changed',
    text: 'The password for your InternshipSeekers account was changed. If you did not make this change, contact the site administrator immediately.'
  });
}

module.exports = { isEmailConfigured, sendPasswordResetEmail, sendPasswordChangedEmail };
