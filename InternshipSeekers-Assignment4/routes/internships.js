const express = require('express');
const connectDB = require('../config/db');
const Internship = require('../models/Internship');
const ExternalAdvertisement = require('../models/ExternalAdvertisement');
const { getAdvertisementPricing } = require('../services/advertising');

const router = express.Router();

router.get('/advertisement-pricing', async (request, response, next) => {
  try { return response.json(await getAdvertisementPricing()); }
  catch (error) { return next(error); }
});

router.get('/', async (request, response, next) => {
  try {
    await connectDB();
    const filter = { isActive: true, $or: [{ deadline: null }, { deadline: { $gte: new Date() } }] };
    const search = typeof request.query.search === 'string' ? request.query.search.trim().slice(0, 100) : '';
    const location = typeof request.query.location === 'string' ? request.query.location.trim().slice(0, 100) : '';
    if (search) {
      const escapedSearch = search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const searchRegex = new RegExp(escapedSearch, 'i');
      filter.$and = [{ $or: [{ title: searchRegex }, { requiredSkills: searchRegex }] }];
    }
    if (location) {
      const escapedLocation = location.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      filter.location = new RegExp(`^${escapedLocation}$`, 'i');
    }
    if (request.query.featured === 'true') {
      filter.isFeatured = true;
      filter.adStatus = 'approved';
      filter.$and = [{ $or: [{ adExpiresAt: null }, { adExpiresAt: { $gte: new Date() } }] }];
    }
    const internships = await Internship.find(filter)
      .sort({ isFeatured: -1, createdAt: -1 })
      .select('-adPaymentReference -adRequestedAt -adReviewedBy -adReviewedAt -adRejectionReason')
      .populate('companyId', 'companyName industry accountType isActive');
    const results = internships.map((job) => {
      const result = job.toObject();
      const hasRegisteredEmployer = result.companyId?.accountType === 'employer' && result.companyId?.isActive !== false;
      if (result.companyId) {
        delete result.companyId.accountType;
        delete result.companyId.isActive;
      }
      return {
        ...result,
        companyName: job.companyId?.companyName || 'Company',
        companyIndustry: job.companyId?.industry || '',
        hasRegisteredEmployer,
        id: String(job._id)
      };
    });
    if (request.query.featured === 'true') {
      const now = new Date();
      const externalAds = await ExternalAdvertisement.find({
        isActive: true,
        $and: [
          { $or: [{ startsAt: null }, { startsAt: { $lte: now } }] },
          { $or: [{ endsAt: null }, { endsAt: { $gte: now } }] }
        ]
      }).sort({ createdAt: -1 }).limit(100).lean();
      results.push(...externalAds.map((ad) => ({
        _id: String(ad._id),
        id: String(ad._id),
        isExternal: true,
        title: ad.title,
        companyName: ad.advertiserName,
        description: ad.description,
        imageUrl: ad.imageUrl,
        sourceUrl: ad.destinationUrl,
        buttonLabel: ad.buttonLabel,
        createdAt: ad.createdAt
      })));
    }
    return response.json({ internships: results });
  } catch (error) { return next(error); }
});

module.exports = router;
