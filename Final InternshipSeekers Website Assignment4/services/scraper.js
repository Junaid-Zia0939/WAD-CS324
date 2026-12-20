const dns = require('node:dns').promises;
const net = require('node:net');
const crypto = require('node:crypto');
const cheerio = require('cheerio');
const { z } = require('zod');
const connectDB = require('../config/db');
const TargetUrl = require('../models/TargetUrl');
const Internship = require('../models/Internship');
const { queueInternshipRefresh } = require('./matchingQueue');

const MAX_HTML_BYTES = 2_000_000;
const MAX_PAGE_TEXT = 70_000;
const MAX_REDIRECTS = 4;
const JOBS_SCHEMA = z.object({
  internships: z.array(z.object({
    title: z.string().trim().min(2).max(180),
    description: z.string().trim().max(12000).default(''),
    category: z.string().trim().max(60).nullable().default(null),
    requiredSkills: z.array(z.string().trim().min(1).max(60)).max(30).default([]),
    degreeKeywords: z.array(z.string().trim().min(1).max(80)).max(12).default([]),
    minSemester: z.number().int().min(1).max(8).nullable().default(null),
    maxSemester: z.number().int().min(1).max(8).nullable().default(null),
    minimumCgpa: z.number().min(0).max(4).nullable().default(null),
    location: z.string().trim().max(160).nullable().default(null),
    workMode: z.enum(['Remote', 'Hybrid', 'On-site']).nullable().default(null),
    duration: z.string().trim().max(80).nullable().default(null),
    stipend: z.number().min(0).nullable().default(null),
    compensationText: z.string().trim().max(100).nullable().default(null),
    startMonth: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/).nullable().default(null),
    endMonth: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/).nullable().default(null),
    startDate: z.string().nullable().default(null),
    endDate: z.string().nullable().default(null),
    deadline: z.string().nullable().default(null),
    sourceUrl: z.string().url().nullable().default(null),
    imageUrl: z.string().url().nullable().default(null)
  }).strict()).max(30)
}).strict();

function isPublicAddress(address) {
  const version = net.isIP(address);
  if (version === 4) {
    const parts = address.split('.').map(Number);
    const [a, b] = parts;
    if (a === 0 || a === 10 || a === 127 || a >= 224) return false;
    if (a === 100 && b >= 64 && b <= 127) return false;
    if (a === 169 && b === 254) return false;
    if (a === 172 && b >= 16 && b <= 31) return false;
    if (a === 192 && [0, 168].includes(b)) return false;
    if (a === 198 && [18, 19, 51].includes(b)) return false;
    if (a === 203 && b === 0) return false;
    return true;
  }
  if (version === 6) {
    const normalized = address.toLowerCase();
    if (normalized.startsWith('::ffff:')) return isPublicAddress(normalized.slice(7));
    // Public IPv6 unicast currently resides in 2000::/3. Exclude documentation.
    return /^[23][0-9a-f]{3}:/i.test(normalized) && !/^2001:db8:/i.test(normalized);
  }
  return false;
}

async function validatePublicUrl(value) {
  let parsed;
  try { parsed = new URL(value); } catch (error) { throw new Error('Invalid URL.'); }
  if (!['http:', 'https:'].includes(parsed.protocol) || parsed.username || parsed.password) {
    throw new Error('Only public HTTP or HTTPS URLs are allowed.');
  }
  if (parsed.hostname === 'localhost' || parsed.hostname.endsWith('.localhost') || parsed.hostname.endsWith('.local')) {
    throw new Error('Local network URLs are not allowed.');
  }
  const records = net.isIP(parsed.hostname)
    ? [{ address: parsed.hostname }]
    : await dns.lookup(parsed.hostname, { all: true, verbatim: true });
  if (!records.length || records.some(({ address }) => !isPublicAddress(address))) {
    throw new Error('The URL resolves to a non-public network address.');
  }
  return parsed;
}

async function fetchCareerPage(initialUrl) {
  let currentUrl = initialUrl;
  for (let redirect = 0; redirect <= MAX_REDIRECTS; redirect += 1) {
    const parsed = await validatePublicUrl(currentUrl);
    const response = await fetch(parsed, {
      redirect: 'manual',
      signal: AbortSignal.timeout(15000),
      headers: {
        'User-Agent': 'InternshipSeekersBot/1.0 (+internship discovery)',
        Accept: 'text/html,application/xhtml+xml;q=0.9'
      }
    });
    if ([301, 302, 303, 307, 308].includes(response.status)) {
      const location = response.headers.get('location');
      if (!location || redirect === MAX_REDIRECTS) throw new Error('Too many or invalid redirects.');
      currentUrl = new URL(location, parsed).href;
      continue;
    }
    if (!response.ok) throw new Error(`The target site returned HTTP ${response.status}.`);
    const type = response.headers.get('content-type') || '';
    if (!/text\/html|application\/xhtml\+xml/i.test(type)) throw new Error('The target URL did not return an HTML page.');
    const declaredLength = Number(response.headers.get('content-length'));
    if (declaredLength > MAX_HTML_BYTES) throw new Error('The page is too large to process.');
    const reader = response.body.getReader();
    const chunks = [];
    let byteCount = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      byteCount += value.byteLength;
      if (byteCount > MAX_HTML_BYTES) {
        await reader.cancel();
        throw new Error('The page is too large to process.');
      }
      chunks.push(value);
    }
    const html = Buffer.concat(chunks.map((chunk) => Buffer.from(chunk))).toString('utf8');
    return { html, finalUrl: parsed.href };
  }
  throw new Error('Could not fetch the target page.');
}

async function extractPrimaryImageForUrl(url) {
  try {
    const { html, finalUrl } = await fetchCareerPage(url);
    const pageData = extractPageData(html, finalUrl);
    return pageData.images.find((image) => /open graph/i.test(image.alt))?.url
      || pageData.images.find((image) => !/(logo|icon|sprite|avatar|tracking|pixel)/i.test(image.alt))?.url
      || '';
  } catch (error) {
    return '';
  }
}

function extractPageData(html, baseUrl) {
  const $ = cheerio.load(html);
  $('script, style, nav, footer, noscript, iframe, svg, form, header').remove();
  const pageText = $('body').text().replace(/\s+/g, ' ').trim().slice(0, MAX_PAGE_TEXT);
  const links = [];
  $('a[href]').each((_, element) => {
    if (links.length >= 120) return;
    const label = $(element).text().replace(/\s+/g, ' ').trim().slice(0, 180);
    try {
      const url = new URL($(element).attr('href'), baseUrl);
      if (label && ['http:', 'https:'].includes(url.protocol)) links.push({ label, url: url.href });
    } catch (error) { /* Ignore malformed links. */ }
  });
  const images = [];
  const addImage = (value, alt) => {
    if (!value || images.length >= 60) return;
    try {
      const url = new URL(String(value).split(',')[0].trim().split(/\s+/)[0], baseUrl);
      if (['http:', 'https:'].includes(url.protocol) && !images.some((image) => image.url === url.href)) {
        images.push({ alt: String(alt || '').slice(0, 160), url: url.href });
      }
    } catch (error) { /* Ignore malformed image URLs. */ }
  };
  $('meta[property="og:image"], meta[property="og:image:secure_url"], meta[name="twitter:image"], link[rel="image_src"]').each((_, element) => {
    addImage($(element).attr('content') || $(element).attr('href'), 'Open Graph page image');
  });
  $('img').each((_, element) => {
    if (images.length >= 60) return;
    const src = $(element).attr('src') || $(element).attr('data-src') || $(element).attr('data-lazy-src') || $(element).attr('data-original');
    addImage(src, $(element).attr('alt'));
    addImage($(element).attr('srcset') || $(element).attr('data-srcset'), $(element).attr('alt'));
  });
  return { pageText, links, images };
}

function parseDeadline(value) {
  const text = String(value || '').trim().replace(/(\d)(st|nd|rd|th)\b/gi, '$1');
  if (!text) return null;
  const createDate = (year, month, day) => {
    const date = new Date(Date.UTC(year, month - 1, day));
    return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day ? date : null;
  };
  let match = text.match(/\b(\d{4})-(\d{1,2})-(\d{1,2})\b/);
  if (match) return createDate(Number(match[1]), Number(match[2]), Number(match[3]));
  match = text.match(/\b(\d{1,2})[/.\-](\d{1,2})[/.\-](\d{4})\b/);
  if (match) {
    const first = Number(match[1]);
    const second = Number(match[2]);
    const day = first > 12 ? first : second > 12 ? second : first;
    const month = first > 12 ? second : second > 12 ? first : second;
    return createDate(Number(match[3]), month, day);
  }
  if (!/\b\d{4}\b/.test(text)) return null;
  const date = new Date(text);
  return Number.isNaN(date.getTime()) ? null : createDate(date.getUTCFullYear(), date.getUTCMonth() + 1, date.getUTCDate());
}

function normalizeExtractedJob(job, target, finalUrl, pageData) {
  const allowedLinks = new Set(pageData.links.map(({ url }) => url));
  const allowedImages = new Set(pageData.images.map(({ url }) => url));
  const cleanUrl = (value) => {
    if (!value) return '';
    try {
      const url = new URL(value);
      return ['http:', 'https:'].includes(url.protocol) && allowedLinks.has(url.href) ? url.href.slice(0, 2000) : '';
    } catch (error) { return ''; }
  };
  const cleanImageUrl = (value) => {
    try {
      const url = new URL(value);
      return ['http:', 'https:'].includes(url.protocol) && allowedImages.has(url.href) ? url.href.slice(0, 2000) : '';
    } catch (error) { return ''; }
  };
  const title = job.title.trim();
  const deadline = parseDeadline(job.deadline);
  const startDate = parseDeadline(job.startDate);
  let endDate = parseDeadline(job.endDate);
  if (startDate && endDate && endDate < startDate) endDate = null;
  if (deadline && deadline.getTime() < Date.now()) return null;
  const minSemester = job.minSemester || 1;
  const maxSemester = job.maxSemester || 8;
  return {
    companyId: target.companyId._id,
    title,
    category: job.category || '',
    source: 'ai_scraped',
    sourceUrl: cleanUrl(job.sourceUrl) || finalUrl,
    imageUrl: cleanImageUrl(job.imageUrl),
    description: job.description || `${title} internship at ${target.companyId.companyName}.`,
    requiredSkills: [...new Set(job.requiredSkills.map((skill) => skill.trim()).filter(Boolean))],
    requiredSkillLevel: 1,
    degreeKeywords: [...new Set(job.degreeKeywords.map((field) => field.trim()).filter(Boolean))],
    minSemester: Math.min(minSemester, maxSemester),
    maxSemester: Math.max(minSemester, maxSemester),
    minimumCgpa: job.minimumCgpa,
    location: job.location || 'Not specified',
    workMode: job.workMode || 'On-site',
    duration: job.duration || '',
    stipend: job.stipend,
    compensationText: job.compensationText || '',
    startMonth: startDate ? startDate.toISOString().slice(0, 7) : job.startMonth || '',
    endMonth: endDate ? endDate.toISOString().slice(0, 7) : job.endMonth || '',
    startDate,
    endDate,
    deadline,
    isActive: true
  };
}

async function extractInternships(pageData, companyName) {
  if (!process.env.GOOGLE_GENERATIVE_AI_API_KEY) throw new Error('GOOGLE_GENERATIVE_AI_API_KEY is not configured.');
  const [{ generateObject }, { createGoogleGenerativeAI }] = await Promise.all([
    import('ai'), import('@ai-sdk/google')
  ]);
  const google = createGoogleGenerativeAI({ apiKey: process.env.GOOGLE_GENERATIVE_AI_API_KEY });
  const result = await generateObject({
    model: google(process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite'),
    schema: JOBS_SCHEMA,
    prompt: `Extract current internship openings from this public company careers page for ${companyName}. Return only genuine internship opportunities that are currently open; exclude full-time jobs, expired roles, and unrelated content. If a value is not stated, use null or an empty array rather than guessing. Keep descriptions factual and concise. Capture the exact internship duration when stated (for example, 8 weeks or 3 months). Capture explicit internship start and end calendar dates when stated, using YYYY-MM-DD; if the source provides only a month, use startMonth or endMonth in YYYY-MM form. Do not invent dates. Capture the explicit application deadline only when the page gives a calendar date; do not infer it from the posting date, crawl date, or phrases like "posted 2 days ago". Return deadlines in YYYY-MM-DD form. For stipend, use a numeric monthly amount only when currency and period are clear; for a range use the stated lower endpoint and preserve the full original wording in compensationText. Otherwise use null for stipend and preserve the exact source wording in compensationText. Use only exact URLs from the provided link and image candidate lists for sourceUrl and imageUrl; never invent URLs. workMode must be Remote, Hybrid, or On-site.\n\nPage text:\n${pageData.pageText}\n\nLink candidates:\n${JSON.stringify(pageData.links)}\n\nImage candidates:\n${JSON.stringify(pageData.images)}`
  });
  return result.object.internships;
}

async function scrapeOneTarget(target, { deferMatching = false } = {}) {
  const now = new Date();
  try {
    const { html, finalUrl } = await fetchCareerPage(target.url);
    const pageData = extractPageData(html, finalUrl);
    if (pageData.pageText.length < 80) throw new Error('The target page contains too little readable text.');
    const contentHash = crypto.createHash('sha256').update(pageData.pageText).digest('hex');
    if (target.contentHash && target.contentHash === contentHash) {
      await TargetUrl.updateOne({ _id: target._id }, { $set: { status: 'scraped', lastChecked: now, lastError: '' } });
      return { scrapedCount: 0, failed: false, unchanged: true };
    }
    const extracted = await extractInternships(pageData, target.companyId.companyName);
    let scrapedCount = 0;
    const internshipIds = [];
    for (const job of extracted) {
      const record = normalizeExtractedJob(job, target, finalUrl, pageData);
      if (!record) continue;
      record.contentHash = crypto.createHash('sha256').update(JSON.stringify(record)).digest('hex');
      record.isMatched = false;
      record.lastSeenAt = now;
      const saved = await Internship.findOneAndUpdate(
        { companyId: target.companyId._id, source: 'ai_scraped', title: record.title, sourceUrl: record.sourceUrl },
        { $set: record },
        { upsert: true, new: true, runValidators: true, setDefaultsOnInsert: true }
      );
      internshipIds.push(saved._id);
      scrapedCount += 1;
    }
    await TargetUrl.updateOne({ _id: target._id }, {
      $set: { status: 'scraped', lastChecked: now, lastError: '', lastJobCount: scrapedCount, contentHash }
    });
    await require('../models/Company').updateOne({ _id: target.companyId._id }, { $set: { lastScrapedAt: now } });
    if (!deferMatching) {
      for (const internshipId of internshipIds) {
        try {
          const pairCount = await queueInternshipRefresh(internshipId);
          if (pairCount > 0) await Internship.updateOne({ _id: internshipId }, { $set: { isMatched: true } });
        }
        catch (error) { console.error('Match refresh after scraping failed:', error.message); }
      }
    }
    return { scrapedCount, failed: false, unchanged: false };
  } catch (error) {
    const message = String(error?.message || 'Scrape failed.').slice(0, 500);
    await TargetUrl.updateOne({ _id: target._id }, {
      $set: { status: 'failed', lastChecked: now, lastError: message }
    }).catch((updateError) => console.error('Could not update failed TargetUrl status:', updateError.message));
    console.error(`Company scrape failed for TargetUrl ${target._id}:`, message);
    return { scrapedCount: 0, failed: true };
  }
}

async function runCompanyScraper({ targetUrlId, limit = 20, deferMatching = false } = {}) {
  await connectDB();
  const filter = { isActive: true };
  if (targetUrlId) filter._id = targetUrlId;
  const targets = await TargetUrl.find(filter).sort({ lastChecked: 1, createdAt: 1 }).limit(Math.min(Math.max(Number(limit) || 20, 1), 50))
    .populate('companyId', 'companyName isActive');
  const summary = { scrapedCount: 0, failedCount: 0, skippedCount: 0, unchangedCount: 0, targetCount: targets.length };
  for (const target of targets) {
    if (!target.companyId || !target.companyId.isActive) {
      summary.skippedCount += 1;
      continue;
    }
    const result = await scrapeOneTarget(target, { deferMatching });
    summary.scrapedCount += result.scrapedCount;
    if (result.failed) summary.failedCount += 1;
    if (result.unchanged) summary.unchangedCount += 1;
  }
  return summary;
}

module.exports = { runCompanyScraper, extractPageData, normalizeExtractedJob, extractPrimaryImageForUrl };
