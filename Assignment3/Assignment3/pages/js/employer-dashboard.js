// employer-dashboard.js - Employer dashboard: add internships and see suggested students.
// Wrapped in DOMContentLoaded so the HTML exists before this code runs.
document.addEventListener('DOMContentLoaded', function () {
  const activeAccount = JSON.parse(sessionStorage.getItem('internshipSeekersActiveAccount') || 'null');
  if (!activeAccount || activeAccount.role !== 'employer') window.location.replace('login.html');
  const employer = JSON.parse(localStorage.getItem('internshipSeekersEmployerProfile') || '{}');
  document.getElementById('company-title').textContent = employer.company || 'Company profile';
  document.getElementById('company-summary').textContent = [employer.contact, employer.industry, employer.email].filter(Boolean).join(' · ') || 'No company profile has been created yet.';
  const roleStorageKey = 'internshipSeekersEmployerRoles';
  const allRoles = JSON.parse(localStorage.getItem(roleStorageKey) || '[]');
  const myRoles = allRoles.filter((role) => role.email === employer.email);
  const rolesList = document.getElementById('employer-internships');
  const showRoles = () => {
    rolesList.replaceChildren();
    myRoles.forEach((role) => {
      const item = document.createElement('article');
      item.className = 'internship-card';
      const info = document.createElement('div');
      info.className = 'job-row';
      const title = document.createElement('div');
      title.className = 'job-title';
      title.textContent = role.title;
      const details = document.createElement('p');
      details.className = 'job-meta';
      details.textContent = `${role.skills.join(', ')} · Semesters ${role.minSemester}–${role.maxSemester} · ${role.workMode} · ${role.location}`;
      info.append(title, details);
      item.append(info);
      rolesList.append(item);
    });
  };
  showRoles();
  document.getElementById('internship-form').addEventListener('submit', (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    const minimumSemester = Number(form.elements.minSemester.value);
    const maximumSemester = Number(form.elements.maxSemester.value);
    const message = document.getElementById('internship-message');
    if (minimumSemester > maximumSemester) {
      message.textContent = 'The maximum semester must be the same as or higher than the minimum semester.';
      return;
    }
    const skills = form.elements.skills.value.split(',').map((skill) => skill.trim()).filter(Boolean);
    if (!skills.length) {
      message.textContent = 'Enter at least one required skill, separated by commas.';
      return;
    }
    const degreeKeywords = form.elements.degrees.value.split(',').map((degree) => degree.trim().toLowerCase()).filter(Boolean);
    const experienceKeywords = form.elements.experience.value.trim();
    const role = {
      id: `employer-${Date.now()}`,
      email: employer.email,
      title: form.elements.title.value.trim(),
      company: employer.company || 'Employer',
      description: form.elements.description.value.trim(),
      skills,
      requiredSkillLevel: Number(form.elements.skillLevel.value),
      degreeKeywords,
      minSemester: minimumSemester,
      maxSemester: maximumSemester,
      location: form.elements.location.value.trim(),
      workMode: form.elements.workMode.value,
      duration: form.elements.duration.value.trim(),
      compensation: form.elements.compensation.value.trim() || 'Not specified',
      startMonth: form.elements.startMonth.value,
      experienceKeywords,
      deadline: 'Not specified',
      responsibilities: ['Complete the work described for this internship.'],
      requirements: [
        `Required skills: ${skills.join(', ')} (minimum skill level ${form.elements.skillLevel.value}).`,
        `Preferred degrees or fields: ${degreeKeywords.length ? degreeKeywords.join(', ') : 'Any relevant field'}.`,
        `Eligible semesters: ${minimumSemester} to ${maximumSemester}.`,
        `Work setup: ${form.elements.workMode.value} in ${form.elements.location.value.trim()}.`
      ],
      application: 'Apply with your student profile.'
    };
    if (experienceKeywords) {
      role.requirements.push(`Preferred experience: ${experienceKeywords}.`);
    }
    allRoles.push(role);
    localStorage.setItem(roleStorageKey, JSON.stringify(allRoles));
    myRoles.push(role);
    showRoles();
    form.reset();
    form.elements.skillLevel.value = '1';
    form.elements.minSemester.value = '1';
    form.elements.maxSemester.value = '8';
    message.textContent = 'Internship added.';
  });
  const candidates = [
    { name: 'Ayesha Khan', degree: 'BS Computer Science · 6th semester', university: 'Lahore University of Management Sciences', skills: ['JavaScript', 'React', 'UI testing'], area: 'Technology' },
    { name: 'Hamza Ali', degree: 'BS Data Science · 5th semester', university: 'National University of Sciences and Technology', skills: ['Python', 'SQL', 'Data visualization'], area: 'Technology' },
    { name: 'Mariam Siddiqui', degree: 'BBA · 7th semester', university: 'Institute of Business Administration', skills: ['Market research', 'Communication', 'Excel'], area: 'Business' },
    { name: 'Zara Ahmed', degree: 'BS Visual Communication · 6th semester', university: 'Indus Valley School of Art and Architecture', skills: ['Figma', 'Prototyping', 'User research'], area: 'Design' }
  ];
  const industry = (employer.industry || '').toLowerCase();
  const area = /tech|software|information|computer|it\b/.test(industry) ? 'Technology' : /design|creative|media/.test(industry) ? 'Design' : /business|finance|market|consult/.test(industry) ? 'Business' : '';
  const orderedCandidates = candidates.slice().sort((a, b) => Number(b.area === area) - Number(a.area === area));
  const candidateList = document.getElementById('candidate-list');
  orderedCandidates.forEach((candidate) => {
    const card = document.createElement('article');
    card.className = 'card candidate-card';
    const heading = document.createElement('h3');
    heading.textContent = candidate.name;
    const badge = document.createElement('span');
    badge.className = 'badge';
    badge.textContent = `${candidate.area} match`;
    const degree = document.createElement('p');
    degree.className = 'job-meta';
    degree.textContent = candidate.degree;
    const school = document.createElement('p');
    school.className = 'muted';
    school.textContent = candidate.university;
    const skills = document.createElement('p');
    skills.textContent = `Skills: ${candidate.skills.join(', ')}`;
    card.append(heading, badge, degree, school, skills);
    candidateList.append(card);
  });
  document.getElementById('clear-employer').addEventListener('click', () => {
    ['internshipSeekersEmployerProfile', 'internshipSeekersEmployerAccount'].forEach((key) => localStorage.removeItem(key));
    sessionStorage.removeItem('internshipSeekersActiveAccount');
    window.location.reload();
  });
});
