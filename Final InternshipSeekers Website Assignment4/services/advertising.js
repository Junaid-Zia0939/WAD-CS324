const connectDB = require('../config/db');
const AdPricing = require('../models/AdPricing');

const PACKAGE_DAYS = [7, 14, 30];
const RATE_FIELDS = new Map([[7, 'rate7Days'], [14, 'rate14Days'], [30, 'rate30Days']]);
// Starter prices for featured placement. Admin-managed values and environment
// overrides take precedence over these defaults.
const DEFAULT_RATES = new Map([[7, 500], [14, 900], [30, 1500]]);

function environmentRate(days) {
  const raw = process.env[`AD_RATE_${days}_DAYS`];
  const rate = Number(raw);
  return raw && Number.isFinite(rate) && rate > 0 ? rate : null;
}

function validEmail(value) {
  const email = String(value || '').trim();
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? email : '';
}

async function getAdvertisementPricing() {
  await connectDB();
  const stored = await AdPricing.findOne({ key: 'default' }).lean();
  const rates = Object.fromEntries(PACKAGE_DAYS.map((days) => {
    const field = RATE_FIELDS.get(days);
    return [days, stored ? stored[field] : (environmentRate(days) ?? DEFAULT_RATES.get(days))];
  }));
  const contactEmail = stored ? validEmail(stored.contactEmail) : validEmail(process.env.ADVERTISING_CONTACT_EMAIL);
  const plans = PACKAGE_DAYS.flatMap((durationDays) => {
    const price = Number(rates[durationDays]);
    if (!Number.isFinite(price) || price <= 0) return [];
    return [{ durationDays, price, currency: 'PKR' }];
  });
  return { rates, plans, contactEmail };
}

async function getAdvertisementPlan(durationDays) {
  const { plans } = await getAdvertisementPricing();
  return plans.find((plan) => plan.durationDays === Number(durationDays)) || null;
}

module.exports = { PACKAGE_DAYS, RATE_FIELDS, getAdvertisementPricing, getAdvertisementPlan };
