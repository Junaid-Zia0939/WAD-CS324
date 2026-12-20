const crypto = require('node:crypto');
const express = require('express');
const jwt = require('jsonwebtoken');
const { runNightlyMatching } = require('../services/matcher');
const { runNightlyPipeline } = require('../services/nightlyPipeline');

const router = express.Router();

function matchesCronSecret(request) {
  const configuredSecret = process.env.CRON_SECRET;
  const authorization = request.get('authorization') || '';
  const suppliedSecret = authorization.startsWith('Bearer ') ? authorization.slice(7) : '';
  if (!configuredSecret || !suppliedSecret) return false;
  const expected = Buffer.from(configuredSecret);
  const actual = Buffer.from(suppliedSecret);
  return expected.length === actual.length && crypto.timingSafeEqual(expected, actual);
}

function hasAdminSession(request) {
  const token = request.cookies?.authToken;
  if (!token || !process.env.JWT_SECRET) return false;
  try {
    const payload = jwt.verify(token, process.env.JWT_SECRET);
    return Boolean(payload.id && payload.email && payload.role === 'admin');
  } catch (error) {
    return false;
  }
}

function requireCronAccess(request, response) {
  if (!matchesCronSecret(request) && !hasAdminSession(request)) {
    response.status(401).json({ error: 'Unauthorized' });
    return false;
  }
  return true;
}

router.get('/nightly-pipeline', async (request, response, next) => {
  if (!requireCronAccess(request, response)) return;
  try {
    const summary = await runNightlyPipeline();
    return response.status(200).json(summary);
  } catch (error) {
    return next(error);
  }
});

router.post('/match-nightly', async (request, response, next) => {
  if (!requireCronAccess(request, response)) return;
  try {
    const summary = await runNightlyMatching();
    return response.status(200).json(summary);
  } catch (error) {
    return next(error);
  }
});

module.exports = router;
