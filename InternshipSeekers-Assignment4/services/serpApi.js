const crypto = require('node:crypto');
const Company = require('../models/Company');
const Internship = require('../models/Internship');
const TargetUrl = require('../models/TargetUrl');
const connectDB = require('../config/db');
const { extractPrimaryImageForUrl } = require('./scraper');

const DEFAULT_QUERIES = [
  'software engineering internship Pakistan',
  'computer science internship Pakistan'
];
const JOB_BOARD_HOSTS = new Set([
  'linkedin.com', 'indeed.com', 'glassdoor.com', 'ziprecruiter.com', 'monster.com',
  'jooble.org', 'bayt.com', 'rozee.pk', 'mustakbil.com', 'google.com'
]);
const KNOWN_SKILLS = [
  'JavaScript', 'TypeScript', 'Python', 'Java', 'C++', 'C#', 'C', 'SQL', 'HTML', 'CSS',
  'React', 'Node.js', 'Express', 'MongoDB', 'PostgreSQL', 'Git', 'Docker', 'AWS',
  'Machine Learning', 'Data Analysis', 'Figma', 'UI/UX', 'Excel'
];

function sha256(value) {
  return crypto.createHash('sha256').update(String(value)).digest('hex');
}

function normalizeCompanyName(name) {
  return String(name || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

function exactNamePattern(name) {
  return new RegExp(`^${String(name).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i');
}

function safeWebUrl(value) {
  try {
    const url = new URL(value);
    return ['http:', 'https:'].includes(url.protocol) ? url.href.slice(0, 2000) : '';
  } catch (error) { return ''; }
}

function getApplyLinks(job) {
  const links = [...(Array.isArray(job.apply_options) ? job.apply_options : []), ...(Array.isArray(job.related_links) ? job.related_links : [])];
  return [...new Map(links.map((item) => ({ title: String(item.title || item.source || ''), url: safeWebUrl(item.link || item.url) }))
    .filter((item) => item.url && new URL(item.url).hostname.toLowerCase() !== 'google.com')
    .map((item) => [item.url, item])).values()];
}

function extractListingImage(job) {
  const candidates = [job.thumbnail, job.image_url, job.image, job.company_logo, job.company_logo_url, job.logo,
    ...(Array.isArray(job.images) ? job.images.map((image) => typeof image === 'string' ? image : image?.url || image?.link) : [])];
  return candidates.map(safeWebUrl).find(Boolean) || '';
}

function isLikelyCompanyDomain(companyName, value) {
  try {
    const host = new URL(value).hostname.toLowerCase().replace(/^www\./, '');
    if ([...JOB_BOARD_HOSTS].some((blocked) => host === blocked || host.endsWith(`.${blocked}`))) return false;
    const companyTokens = normalizeCompanyName(companyName).split(' ').filter((token) => token.length >= 3);
    const hostTokens = host.replace(/\.[a-z]{2,}$/i, '').split(/[.-]+/);
    return companyTokens.some((token) => hostTokens.includes(token));
  } catch (error) { return false; }
}

function getCompanyWebsite(job, companyName) {
  const candidates = getApplyLinks(job);
  const labeled = candidates.find(({ title, url }) => /company|employer|career|website|official/i.test(title) && isLikelyCompanyDomain(companyName, url));
  return (labeled || candidates.find(({ url }) => isLikelyCompanyDomain(companyName, url)))?.url || '';
}

function isInternship(job) {
  const text = `${job.title || ''} ${job.description || ''}`;
  return /\bintern(ship)?\b/i.test(text) && !/\b(full[- ]time|permanent|senior manager)\b/i.test(String(job.title || ''));
}

function extractSkills(description) {
  const text = String(description || '').toLowerCase();
  return KNOWN_SKILLS.filter((skill) => {
    const escaped = skill.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return new RegExp(`(^|[^a-z0-9+#])${escaped}([^a-z0-9+#]|$)`, 'i').test(text);
  });
}

function extractCompensation(job) {
  const extensionPay = (job.extensions || []).find((item) =>
    /(?:PKR|Rs\.?|USD|US\$|\$|\d[\d,.]*\s*[KMB]\b|\d[\d,.]*\s*(?:a month|per month|a year|per year|per annum|per hour|hourly))/i.test(String(item))
  );
  const text = String(job.detected_extensions?.salary || extensionPay || '').replace(/\s+/g, ' ').trim().slice(0, 100);
  if (!text) return { stipend: null, compensationText: '' };

  // Stipends are stored in PKR/month. Keep foreign-currency and hourly figures
  // textual rather than guessing an exchange rate or monthly hours.
  if (/\bUSD\b|US\$|\$/i.test(text) || /\b(?:hour|hourly)\b/i.test(text)) {
    return { stipend: null, compensationText: text };
  }
  const amountMatches = [...text.matchAll(/(?:PKR|Rs\.?|₨)?\s*(\d[\d,]*(?:\.\d+)?)\s*([KMB])?/gi)];
  if (!amountMatches.length) return { stipend: null, compensationText: text };
  const first = amountMatches[0];
  let amount = Number(first[1].replace(/,/g, ''));
  const multiplier = String(first[2] || '').toUpperCase();
  if (multiplier === 'K') amount *= 1_000;
  if (multiplier === 'M') amount *= 1_000_000;
  if (multiplier === 'B') amount *= 1_000_000_000;

  if (/\b(?:year|yearly|annual|annum|p\.a\.)\b/i.test(text)) amount /= 12;
  else if (/\b(?:week|weekly)\b/i.test(text)) amount *= 52 / 12;
  else if (!/\b(?:month|monthly|per\s+mo\b|a\s+mo\b)\b/i.test(text)) {
    return { stipend: null, compensationText: text };
  }
  return { stipend: Number.isFinite(amount) ? Math.round(amount) : null, compensationText: text };
}

function parseExplicitDeadline(value) {
  const text = String(value || '').trim();
  if (!text) return null;
  const normalized = text.replace(/(\d)(st|nd|rd|th)\b/gi, '$1');
  const toISO = (year, month, day) => {
    const date = new Date(Date.UTC(year, month - 1, day));
    return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day
      ? `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}` : null;
  };
  let match = normalized.match(/\b(\d{4})-(\d{1,2})-(\d{1,2})\b/);
  if (match) return toISO(Number(match[1]), Number(match[2]), Number(match[3]));
  match = normalized.match(/\b(\d{1,2})[/.](\d{1,2})[/.](\d{4})\b/);
  if (match) {
    const first = Number(match[1]);
    const second = Number(match[2]);
    const day = first > 12 ? first : second > 12 ? second : first;
    const month = first > 12 ? second : second > 12 ? first : second;
    return toISO(Number(match[3]), month, day);
  }
  match = normalized.match(/\b([A-Za-z]+\s+\d{1,2},?\s+\d{4}|\d{1,2}\s+[A-Za-z]+\s+\d{4})\b/);
  if (!match) return null;
  const date = new Date(match[1]);
  return Number.isNaN(date.getTime()) ? null : toISO(date.getUTCFullYear(), date.getUTCMonth() + 1, date.getUTCDate());
}

function extractDeadline(job) {
  const explicitFields = [job.deadline, job.detected_extensions?.deadline,
    ...(job.extensions || []).filter((value) => /deadline|apply\s+by|closing\s+date/i.test(value))]
    .filter((value) => typeof value === 'string');
  for (const value of explicitFields) {
    const date = parseExplicitDeadline(value.replace(/.*?(?:deadline|apply\s+by|closing\s+date)\s*(?:is|on|:|-)?\s*/i, ''));
    if (date) return date;
  }
  const description = String(job.description || '');
  const phrases = [
    /(?:application\s+)?deadline\s*(?:is|on|:|-)?\s*([^.;\n]{1,60})/i,
    /apply\s+(?:by|before|no\s+later\s+than)\s+([^.;\n]{1,60})/i,
    /applications?\s+(?:close|closing)\s+(?:on\s+)?([^.;\n]{1,60})/i
  ];
  for (const phrase of phrases) {
    const match = description.match(phrase);
    const date = match && parseExplicitDeadline(match[1]);
    if (date) return date;
  }
  return null;
}

function extractDuration(job) {
  const explicitValues = [job.duration, job.detected_extensions?.duration,
    ...(job.extensions || []).filter((value) => /duration|length|weeks?|months?/i.test(String(value)))];
  const text = [job.title, job.description, ...explicitValues].filter((value) => typeof value === 'string').join(' ');
  const match = text.match(/\b(?:\d{1,2}\s*[-–]\s*\d{1,2}|\d{1,2})\s*(?:weeks?|months?)\b/i);
  return match ? match[0].replace(/\s+/g, ' ').trim().slice(0, 80) : '';
}

function extractInternshipDate(job, kind) {
  const label = kind === 'start' ? /start|begin|commence/i : /end|finish|conclude/i;
  const fieldValues = [job[`${kind}_date`], job[`${kind}Date`], job.detected_extensions?.[`${kind}_date`], job.detected_extensions?.[`${kind}Date`],
    ...(job.extensions || []).filter((value) => label.test(String(value)))].filter((value) => typeof value === 'string');
  for (const value of fieldValues) {
    const date = parseExplicitDeadline(value);
    if (date) return date;
  }
  const text = `${job.title || ''} ${job.description || ''}`;
  const pattern = kind === 'start'
    ? /\b(?:internship|program|role)?\s*(?:starts?|begins?|commences?)\s+(?:on|from\s+)?([^.;\n]{1,50})/i
    : /\b(?:internship|program|role)?\s*(?:ends?|finishes?|concludes?|runs\s+until)\s+(?:on\s+)?([^.;\n]{1,50})/i;
  const match = text.match(pattern);
  return match ? parseExplicitDeadline(match[1]) : null;
}

function getWorkMode(job) {
  if (job.detected_extensions?.work_from_home || /\bremote\b/i.test(String(job.location || ''))) return 'Remote';
  const description = String(job.description || '').toLowerCase();
  if (/\bhybrid\b/.test(description)) return 'Hybrid';
  return 'On-site';
}

function mapJob(job) {
  const title = String(job.title || '').trim().slice(0, 180);
  const description = String(job.description || '').replace(/\s+/g, ' ').trim().slice(0, 12000);
  const companyName = String(job.company_name || '').trim().slice(0, 160);
  if (!title || !companyName || !isInternship({ ...job, description })) return null;
  const applyLinks = getApplyLinks(job);
  // SerpApi's `link` is commonly a Google Jobs search/details URL. Prefer a
  // concrete application destination and only use `job.link` when external.
  const fallbackUrl = safeWebUrl(job.link);
  const sourceUrl = applyLinks[0]?.url || (fallbackUrl && !new URL(fallbackUrl).hostname.toLowerCase().endsWith('google.com') ? fallbackUrl : '');
  if (!sourceUrl) return null;
  const stableId = String(job.job_id || sha256(`${normalizeCompanyName(companyName)}|${title.toLowerCase()}|${sourceUrl}`)).slice(0, 500);
  const lowerTitle = title.toLowerCase();
  const category = /data|machine learning|analytics/.test(lowerTitle) ? 'Data'
    : /design|ux|ui/.test(lowerTitle) ? 'Design'
      : /business|marketing|finance/.test(lowerTitle) ? 'Business' : 'Technology';
  const compensation = extractCompensation(job);
  const websiteUrl = getCompanyWebsite(job, companyName);
  const startDate = extractInternshipDate({ ...job, description }, 'start');
  const endDate = extractInternshipDate({ ...job, description }, 'end');
  return {
    sourceId: stableId,
    companyName,
    websiteUrl,
    title,
    description: description || `${title} at ${companyName}. See the original listing for full details.`,
    category,
    requiredSkills: extractSkills(description),
    location: String(job.location || 'Pakistan').trim().slice(0, 160),
    workMode: getWorkMode(job),
    stipend: compensation.stipend,
    compensationText: compensation.compensationText,
    sourceUrl,
    imageUrl: extractListingImage(job),
    deadline: extractDeadline({ ...job, description }),
    startMonth: startDate ? startDate.slice(0, 7) : '',
    endMonth: endDate ? endDate.slice(0, 7) : '',
    startDate: startDate ? new Date(`${startDate}T00:00:00.000Z`) : null,
    endDate: endDate && (!startDate || endDate >= startDate) ? new Date(`${endDate}T00:00:00.000Z`) : null,
    duration: extractDuration({ ...job, description }),
    requiredSkillLevel: 1,
    degreeKeywords: [],
    minSemester: 1,
    maxSemester: 8,
    minimumCgpa: null
  };
}

async function findOrCreateCompany(companyName, websiteUrl) {
  const existingAccount = await Company.findOne({
    companyName: exactNamePattern(companyName),
    accountType: { $ne: 'discovered' }
  });
  if (existingAccount) {
    if (websiteUrl && !existingAccount.websiteUrl) {
      existingAccount.websiteUrl = websiteUrl;
      await existingAccount.save();
    }
    return existingAccount;
  }

  const discoveryKey = normalizeCompanyName(companyName) || `company-${sha256(companyName).slice(0, 20)}`;
  const syntheticEmail = `serpapi-${sha256(discoveryKey).slice(0, 32)}@discovered.internshipseekers.invalid`;
  return Company.findOneAndUpdate(
    { discoveryKey },
    {
      $set: { companyName, ...(websiteUrl ? { websiteUrl } : {}) },
      $setOnInsert: {
        discoveryKey,
        email: syntheticEmail,
        accountType: 'discovered',
        isLoginEnabled: false,
        industry: 'Technology',
        isActive: true
      }
    },
    { upsert: true, new: true, runValidators: true, setDefaultsOnInsert: true }
  );
}

function makeContentHash(job) {
  return sha256(JSON.stringify({
    title: job.title,
    description: job.description,
    requiredSkills: job.requiredSkills,
    location: job.location,
    workMode: job.workMode,
    stipend: job.stipend,
    compensationText: job.compensationText,
    duration: job.duration,
    startDate: job.startDate,
    endDate: job.endDate,
    deadline: job.deadline,
    sourceUrl: job.sourceUrl,
    imageUrl: job.imageUrl
  }));
}

async function upsertJob(job) {
  const company = await findOrCreateCompany(job.companyName, job.websiteUrl);
  if (job.websiteUrl) {
    await TargetUrl.updateOne(
      { companyId: company._id, url: job.websiteUrl },
      { $setOnInsert: { companyId: company._id, url: job.websiteUrl, status: 'pending', isActive: true } },
      { upsert: true, setDefaultsOnInsert: true }
    );
  }

  const contentHash = makeContentHash(job);
  const filter = { companyId: company._id, source: 'serpapi', sourceId: job.sourceId };
  const existing = await Internship.findOne(filter).select('_id contentHash isActive isMatched sourceUrl');
  if (existing && existing.contentHash === contentHash && existing.isActive) {
    await Internship.updateOne(filter, { $set: { lastSeenAt: new Date() } });
    return { changed: false, internshipId: existing._id };
  }

  const saved = await Internship.findOneAndUpdate(
    filter,
    {
      $set: {
        ...job,
        companyId: company._id,
        source: 'serpapi',
        contentHash,
        isMatched: false,
        lastSeenAt: new Date(),
        isActive: true
      }
    },
    { upsert: true, new: true, runValidators: true, setDefaultsOnInsert: true }
  );
  return { changed: true, internshipId: saved._id, isNew: !existing };
}

async function searchGoogleJobs(query, location, apiKey) {
  const url = new URL('https://serpapi.com/search.json');
  url.search = new URLSearchParams({ engine: 'google_jobs', q: query, location, gl: 'pk', hl: 'en', api_key: apiKey });
  const response = await fetch(url, { signal: AbortSignal.timeout(20000), headers: { Accept: 'application/json' } });
  if (!response.ok) throw new Error(`SerpApi returned HTTP ${response.status}.`);
  const payload = await response.json();
  if (payload.error) throw new Error(String(payload.error).slice(0, 400));
  return Array.isArray(payload.jobs_results) ? payload.jobs_results : [];
}

async function discoverSerpApiJobs() {
  const apiKey = process.env.SERPAPI_API_KEY;
  if (!apiKey) throw new Error('SERPAPI_API_KEY is not configured.');
  await connectDB();
  const queries = (process.env.SERPAPI_QUERIES || DEFAULT_QUERIES.join(';'))
    .split(';').map((query) => query.trim()).filter(Boolean).slice(0, 2);
  const location = String(process.env.SERPAPI_LOCATION || 'Pakistan').trim().slice(0, 100);
  let searchCount = 0;
  let searchFailureCount = 0;
  let imageFetchFailureCount = 0;
  let scrapedImageCount = 0;
  const jobs = new Map();
  let missingApplicationUrlCount = 0;
  for (const query of queries) {
    try {
      const results = await searchGoogleJobs(query, location, apiKey);
      searchCount += 1;
      for (const rawJob of results) {
        const job = mapJob(rawJob);
        if (!job && isInternship(rawJob)) missingApplicationUrlCount += 1;
        if (job) jobs.set(`${normalizeCompanyName(job.companyName)}|${job.sourceId}`, job);
      }
    } catch (error) {
      searchFailureCount += 1;
      const safeMessage = String(error.message || 'Unknown error').replaceAll(apiKey, '[redacted]').slice(0, 400);
      console.error('SerpApi job search failed:', safeMessage);
    }
  }
  if (!searchCount) throw new Error('All SerpApi searches failed. Check SERPAPI_API_KEY and provider availability.');

  // Prefer a large image published by the listing page over SerpApi's often
  // small card thumbnail. Give missing images priority, then refresh up to six
  // existing thumbnails each run. A failed page fetch leaves the old image.
  const jobsNeedingImages = [...jobs.values()].sort((a, b) => Number(Boolean(a.imageUrl)) - Number(Boolean(b.imageUrl))).slice(0, 6);
  for (let index = 0; index < jobsNeedingImages.length; index += 3) {
    const batch = jobsNeedingImages.slice(index, index + 3);
    const results = await Promise.all(batch.map(async (job) => {
      const imageUrl = await extractPrimaryImageForUrl(job.sourceUrl);
      if (!imageUrl) imageFetchFailureCount += 1;
      else scrapedImageCount += 1;
      return { job, imageUrl };
    }));
    for (const { job, imageUrl } of results) if (imageUrl) job.imageUrl = imageUrl;
  }

  let newCount = 0;
  let updatedCount = 0;
  let unchangedCount = 0;
  const changedInternshipIds = [];
  for (const job of jobs.values()) {
    const result = await upsertJob(job);
    if (!result.changed) unchangedCount += 1;
    else if (result.isNew) newCount += 1;
    else updatedCount += 1;
    if (result.changed) changedInternshipIds.push(String(result.internshipId));
  }
  let deactivatedStale = 0;
  const unlinkedResult = await Internship.updateMany(
    { source: 'serpapi', isActive: true, $or: [{ sourceUrl: '' }, { sourceUrl: null }] },
    { $set: { isActive: false } }
  );
  if (searchCount === queries.length) {
    const staleCutoff = new Date(Date.now() - 21 * 24 * 60 * 60 * 1000);
    const staleResult = await Internship.updateMany({
      source: 'serpapi', isActive: true, lastSeenAt: { $lt: staleCutoff }
    }, { $set: { isActive: false } });
    deactivatedStale = staleResult.modifiedCount || 0;
  }
  return {
    searches: searchCount,
    searchFailures: searchFailureCount,
    discoveredCompanies: new Set([...jobs.values()].map((job) => normalizeCompanyName(job.companyName))).size,
    discovered: jobs.size,
    newInternships: newCount,
    updatedInternships: updatedCount,
    unchangedInternships: unchangedCount,
    skippedMissingApplicationUrl: missingApplicationUrlCount,
    deactivatedWithoutApplicationUrl: unlinkedResult.modifiedCount || 0,
    imagesExtractedFromListingPages: scrapedImageCount,
    listingImageFetchFailures: imageFetchFailureCount,
    listingsWithoutImage: [...jobs.values()].filter((job) => !job.imageUrl).length,
    deactivatedStale,
    changedInternshipIds
  };
}

module.exports = { discoverSerpApiJobs };
