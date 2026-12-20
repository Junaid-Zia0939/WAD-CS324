const jwt = require('jsonwebtoken');
const connectDB = require('../config/db');
const Student = require('../models/Student');
const Company = require('../models/Company');
const Admin = require('../models/Admin');

async function verifyToken(request, response, next) {
  const token = request.cookies?.authToken;
  if (!token) return response.status(401).json({ error: 'Not logged in' });
  let payload;
  try {
    payload = jwt.verify(token, process.env.JWT_SECRET);
    if (!payload.id || !payload.role || !payload.email) {
      return response.status(401).json({ error: 'Invalid or expired token' });
    }
  } catch (error) {
    return response.status(401).json({ error: 'Invalid or expired token' });
  }
  try {
    await connectDB();
    const Model = payload.role === 'student' ? Student : payload.role === 'employer' ? Company : payload.role === 'admin' ? Admin : null;
    if (!Model) return response.status(401).json({ error: 'Invalid or expired token' });
    const account = await Model.findById(payload.id).select('isActive credentialVersion accountType isLoginEnabled').lean();
    if (!account || account.isActive === false || (payload.role === 'employer' && (account.accountType === 'discovered' || account.isLoginEnabled === false))) {
      return response.status(401).json({ error: 'Account is unavailable.' });
    }
    const tokenVersion = Number(payload.cv) || 0;
    const accountVersion = Number(account.credentialVersion) || 0;
    if (tokenVersion !== accountVersion) return response.status(401).json({ error: 'Password changed. Please sign in again.' });
    request.user = { id: payload.id, role: payload.role, email: payload.email };
    return next();
  } catch (error) {
    return next(error);
  }
}

function requireRole(allowedRoles) {
  const roles = Array.isArray(allowedRoles) ? allowedRoles : [allowedRoles];
  return (request, response, next) => {
    if (!request.user || !roles.includes(request.user.role)) {
      return response.status(403).json({ error: 'Forbidden' });
    }
    return next();
  };
}

module.exports = { verifyToken, requireRole };
