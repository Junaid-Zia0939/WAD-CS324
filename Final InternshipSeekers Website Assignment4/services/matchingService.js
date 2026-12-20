const normalize = (value) => String(value || '').toLowerCase().replace(/[^a-z0-9+#]+/g, ' ').trim();
const tokens = (value) => new Set(normalize(value).split(/\s+/).filter((word) => word.length > 1));

const SKILL_ALIASES = new Map([
  ['js', 'javascript'], ['ts', 'typescript'], ['node', 'nodejs'], ['node js', 'nodejs'],
  ['react js', 'react'], ['reactjs', 'react'], ['vue js', 'vue'], ['vuejs', 'vue'],
  ['next js', 'nextjs'], ['nextjs', 'nextjs'], ['postgres', 'postgresql'], ['mongo', 'mongodb'],
  ['ml', 'machine learning'], ['ai', 'artificial intelligence'], ['ui ux', 'uiux'],
  ['user interface', 'uiux'], ['user experience', 'uiux'], ['data analytics', 'data analysis']
]);

function canonicalSkill(value) {
  const skill = normalize(value);
  return SKILL_ALIASES.get(skill) || skill;
}

function textSimilarity(preferences, target) {
  const normalizedTarget = normalize(target);
  const targetTokens = tokens(target);
  if (!normalizedTarget) return 0;
  let best = 0;
  for (const preference of preferences) {
    const normalizedPreference = normalize(preference);
    if (!normalizedPreference) continue;
    if (normalizedTarget.includes(normalizedPreference)) return 1;
    const preferenceTokens = tokens(preference);
    if (!preferenceTokens.size) continue;
    const overlap = [...preferenceTokens].filter((word) => targetTokens.has(word)).length;
    best = Math.max(best, overlap / preferenceTokens.size);
  }
  return best;
}

function calculateMatch(student, internship) {
  const studentSkills = (student.skills || []).map((skill) => ({
    name: canonicalSkill(typeof skill === 'string' ? skill : skill.name),
    level: Number(typeof skill === 'string' ? 1 : skill.level) || 1
  })).filter((skill) => skill.name);
  const requiredSkills = (internship.requiredSkills || []).filter(Boolean);
  const requiredLevel = Number(internship.requiredSkillLevel) || 1;
  const skillFit = requiredSkills.length
    ? requiredSkills.reduce((total, required) => {
      const name = canonicalSkill(required);
      const candidate = studentSkills.find((skill) => skill.name === name);
      return total + (candidate ? (candidate.level >= requiredLevel ? 1 : Math.max(0.5, candidate.level / requiredLevel)) : 0);
    }, 0) / requiredSkills.length
    : null;

  const degreeKeywords = (internship.degreeKeywords || []).filter(Boolean);
  const degreeFit = degreeKeywords.length && student.degree
    ? textSimilarity(degreeKeywords, student.degree)
    : null;
  const semester = Number(student.semester);
  const hasSemester = Number.isFinite(semester) && semester > 0;
  const semesterRequired = Number.isFinite(Number(internship.minSemester)) && Number.isFinite(Number(internship.maxSemester))
    && (Number(internship.minSemester) > 1 || Number(internship.maxSemester) < 8);
  const semesterFit = hasSemester && semesterRequired
    ? (semester >= Number(internship.minSemester) && semester <= Number(internship.maxSemester) ? 1 : 0)
    : null;
  const hasCgpa = student.cgpa !== null && student.cgpa !== undefined && Number.isFinite(Number(student.cgpa));
  const hasCgpaRequirement = internship.minimumCgpa !== null && internship.minimumCgpa !== undefined && Number.isFinite(Number(internship.minimumCgpa));
  const cgpaFit = hasCgpa && hasCgpaRequirement ? (Number(student.cgpa) >= Number(internship.minimumCgpa) ? 1 : 0) : null;

  const preferredRoles = (student.preferredRoles || []).filter(Boolean);
  const roleFit = preferredRoles.length
    ? textSimilarity(preferredRoles, `${internship.title || ''} ${internship.category || ''} ${internship.description || ''}`)
    : null;
  const preferredLocation = student.preferredLocation || student.location;
  const locationFit = preferredLocation
    ? (internship.workMode === 'Remote' ? 1 : textSimilarity([preferredLocation], internship.location))
    : null;
  const workModeFit = student.preferredWorkMode
    ? (student.preferredWorkMode === internship.workMode ? 1 : student.preferredWorkMode === 'Hybrid' ? 0.65 : 0.25)
    : null;

  const preferredStart = student.availableFrom || student.availability?.fromMonth || '';
  const jobStart = internship.startMonth || '';
  const availabilityFit = preferredStart && jobStart ? (preferredStart <= jobStart ? 1 : 0) : null;
  const minimumStipend = Number(student.minimumMonthlyStipend);
  const hasMinimumStipend = student.minimumMonthlyStipend !== null && student.minimumMonthlyStipend !== undefined && Number.isFinite(minimumStipend);
  const knownStipend = internship.stipend !== null && internship.stipend !== undefined && Number.isFinite(Number(internship.stipend));
  const stipendFit = hasMinimumStipend && knownStipend
    ? (minimumStipend <= 0 ? 1 : Math.min(1, Number(internship.stipend) / minimumStipend))
    : null;
  const experienceKeywords = String(internship.experienceKeywords || '').split(/[,;|]/).map((word) => word.trim()).filter(Boolean);
  const experienceFit = experienceKeywords.length && student.experience
    ? textSimilarity(experienceKeywords, student.experience)
    : null;

  // Score only dimensions supported by data on both sides. This avoids
  // treating missing CGPA, stipend, dates, or preferences as a match.
  const criteria = [
    ['skills', skillFit, 0.38], ['role', roleFit, 0.15], ['degree', degreeFit, 0.10],
    ['semester', semesterFit, 0.08], ['CGPA', cgpaFit, 0.08], ['location', locationFit, 0.08],
    ['work setup', workModeFit, 0.06], ['availability', availabilityFit, 0.03],
    ['stipend', stipendFit, 0.02], ['experience', experienceFit, 0.02]
  ].filter(([, value]) => value !== null);
  const totalWeight = criteria.reduce((sum, [, , weight]) => sum + weight, 0);
  const score = totalWeight ? Math.round(criteria.reduce((sum, [, value, weight]) => sum + value * weight, 0) / totalWeight * 100) : 0;
  const missingSkills = requiredSkills.filter((required) => !studentSkills.some((skill) => skill.name === canonicalSkill(required)));
  const semesterEligible = semesterFit !== 0;
  const cgpaEligible = cgpaFit !== 0;
  const eligible = semesterEligible && cgpaEligible;
  const reasons = [];
  if (requiredSkills.length) reasons.push(`${requiredSkills.length - missingSkills.length}/${requiredSkills.length} required skills found at or near the requested level`);
  if (missingSkills.length) reasons.push(`skill gaps: ${missingSkills.slice(0, 4).join(', ')}`);
  for (const [label, value] of criteria) {
    if (['skills', 'semester', 'CGPA'].includes(label)) continue;
    reasons.push(`${label} ${value >= 0.75 ? 'fits' : value >= 0.4 ? 'partially fits' : 'is a mismatch'}`);
  }
  if (semesterFit === 0) reasons.push('semester is outside the employer eligibility range');
  if (cgpaFit === 0) reasons.push('CGPA is below the employer minimum');
  reasons.push(`based on ${criteria.length} criteria with data on both sides`);
  return {
    score: eligible ? Math.max(0, Math.min(100, score)) : 0,
    eligible,
    reason: reasons.length ? `${reasons.join('; ')}.` : 'Not enough profile and internship details are available to calculate a reliable fit.'
  };
}

module.exports = { calculateMatch };
