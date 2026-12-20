const { discoverSerpApiJobs } = require('./serpApi');
const { runCompanyScraper } = require('./scraper');
const { runDeltaMatching } = require('./matcher');

async function runNightlyPipeline() {
  const warnings = [];
  let discovery;
  try {
    discovery = await discoverSerpApiJobs();
    delete discovery.changedInternshipIds;
    if (discovery.searchFailures) warnings.push(`${discovery.searchFailures} SerpApi search(es) failed; results from successful searches were retained.`);
  } catch (error) {
    discovery = { error: String(error.message || 'Job discovery failed.').slice(0, 400) };
    warnings.push('SerpApi discovery did not complete; continuing with approved career pages and pending match deltas.');
  }

  const scraping = await runCompanyScraper({ limit: 20, deferMatching: true });
  const matching = await runDeltaMatching();
  return { discovery, scraping, matching, warnings };
}

module.exports = { runNightlyPipeline };
