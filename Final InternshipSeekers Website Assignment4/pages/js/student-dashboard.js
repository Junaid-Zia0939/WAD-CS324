document.addEventListener('DOMContentLoaded', async function () {
  const formatDateOnly = (value) => {
    if (!value) return 'Not specified';
    const date = new Date(`${String(value).slice(0, 10)}T00:00:00`);
    return Number.isNaN(date.getTime()) ? 'Not specified' : date.toLocaleDateString();
  };
  const formatInternshipDate = (dateValue, monthValue) => {
    if (dateValue) return formatDateOnly(dateValue);
    if (!monthValue) return 'Not specified';
    const date = new Date(`${monthValue}-01T00:00:00`);
    return Number.isNaN(date.getTime()) ? 'Not specified' : date.toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
  };
  const request = async (url, options = {}) => {
    const response = await fetch(url, { credentials: 'same-origin', ...options });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || 'Request failed.');
    return result;
  };

  let profile;
  let matches;
  let applications;
  let saved;
  try {
    [({ profile } = await request('../../api/student/profile')),
      ({ matches } = await request('../../api/student/matches')),
      ({ applications } = await request('../../api/student/applications')),
      ({ saved } = await request('../../api/student/saved'))];
  } catch (error) {
    window.location.replace('login.html');
    return;
  }

  const fullName = profile.fullName || [profile.firstName, profile.lastName].filter(Boolean).join(' ');
  document.getElementById('welcome-title').textContent = fullName ? `Welcome back, ${fullName}` : 'Welcome to your dashboard';
  const skillNames = (profile.skills || []).map((skill) => skill.name).filter(Boolean);
  document.getElementById('profile-summary').textContent = [
    [profile.degree, profile.university].filter(Boolean).join(' · '),
    skillNames.length ? `Skills: ${skillNames.join(', ')}` : ''
  ].filter(Boolean).join(' — ') || 'Complete your profile to improve your matches.';
  const completionFields = ['firstName', 'lastName', 'university', 'degree', 'semester', 'cgpa', 'graduationMonth', 'experience', 'preferredLocation', 'preferredWorkMode', 'availableFrom', 'minimumMonthlyStipend', 'linkedinUrl', 'githubUrl', 'portfolioUrl'];
  const completed = completionFields.filter((field) => profile[field] !== '' && profile[field] !== null && profile[field] !== undefined).length + (skillNames.length ? 1 : 0);
  document.getElementById('profile-completion').textContent = `${Math.round(completed / (completionFields.length + 1) * 100)}%`;
  document.getElementById('saved-count').textContent = saved.length;
  document.getElementById('application-count').textContent = applications.length;

  const applicationsList = document.getElementById('applications-list');
  const applicationsEmpty = document.getElementById('applications-empty');
  applicationsEmpty.hidden = applications.length > 0;
  applications.forEach((application) => {
    const item = document.createElement('li');
    item.textContent = `${application.internshipId?.title || 'Internship'} at ${application.companyId?.companyName || 'Company'} — ${application.status}`;
    applicationsList.append(item);
  });

  const savedIds = new Set(saved.map((entry) => String(entry.internshipId?._id)));
  const list = document.getElementById('internships-list');
  const detailContent = document.getElementById('detail-content');
  const appliedIds = new Set(applications.map((entry) => String(entry.internshipId?._id)));
  let selectedMatch = null;
  if (!matches.length) {
    const empty = document.createElement('p');
    empty.className = 'empty-state';
    empty.textContent = 'No internships currently match above 75%. Update your profile or check again after new roles are posted.';
    list.append(empty);
  }

  const fillList = (id, values) => {
    const target = document.getElementById(id);
    target.replaceChildren();
    (values || []).forEach((value) => {
      const item = document.createElement('li');
      item.textContent = value;
      target.append(item);
    });
  };
  const renderDetail = (match) => {
    selectedMatch = match;
    const job = match.internshipId;
    document.getElementById('detail-placeholder').hidden = true;
    detailContent.hidden = false;
    document.getElementById('detail-company').textContent = job.companyId?.companyName || 'Company';
    document.getElementById('detail-title').textContent = job.title;
    document.getElementById('detail-meta').textContent = [job.location, job.workMode, job.category].filter(Boolean).join(' · ');
    document.getElementById('detail-duration').textContent = job.duration || 'Not specified in listing';
    document.getElementById('detail-stipend').textContent = job.compensationText
      || (job.stipend == null ? 'Not specified in listing' : `PKR ${Number(job.stipend).toLocaleString()} per month`);
    document.getElementById('detail-deadline').textContent = formatDateOnly(job.deadline);
    document.getElementById('detail-start-date').textContent = formatInternshipDate(job.startDate, job.startMonth);
    document.getElementById('detail-end-date').textContent = formatInternshipDate(job.endDate, job.endMonth);
    document.getElementById('detail-match').textContent = `${match.matchScore}% match · ${match.matchReason}`;
    document.getElementById('detail-description').textContent = job.description;
    document.getElementById('detail-skills').textContent = `${(job.requiredSkills || []).join(', ')} (minimum proficiency: ${job.requiredSkillLevel})`;
    const registeredEmployerListing = job.hasRegisteredEmployer === true;
    fillList('detail-responsibilities', []);
    fillList('detail-requirements', [
      `Required skills: ${(job.requiredSkills || []).join(', ')}`,
      `Eligible semesters: ${job.minSemester}–${job.maxSemester}`,
      job.minimumCgpa == null ? 'No minimum CGPA specified.' : `Minimum CGPA: ${job.minimumCgpa}`
    ]);
    const applyButton = document.getElementById('detail-apply');
    applyButton.hidden = !registeredEmployerListing;
    applyButton.disabled = !registeredEmployerListing || appliedIds.has(String(job._id));
    applyButton.textContent = appliedIds.has(String(job._id)) ? 'Applied with profile' : 'Apply with profile';
    const externalApply = document.getElementById('detail-external-apply');
    const safeExternalUrl = (() => {
      try {
        const url = new URL(job.sourceUrl || '');
        return ['http:', 'https:'].includes(url.protocol) ? url.href : '';
      } catch (error) { return ''; }
    })();
    externalApply.href = safeExternalUrl || '#';
    externalApply.hidden = !safeExternalUrl;
    document.getElementById('detail-application').textContent = registeredEmployerListing
      ? 'Apply with your InternshipSeekers profile or visit the employer’s website.'
      : safeExternalUrl
        ? 'This employer is not registered on InternshipSeekers. Apply by visiting the internship website.'
        : 'This employer is not registered on InternshipSeekers and this listing has no application website link.';
    const saveButton = document.getElementById('detail-save');
    saveButton.textContent = savedIds.has(String(job._id)) ? 'Remove saved role' : 'Save role';
  };

  matches.forEach((match) => {
    const job = match.internshipId;
    const card = document.createElement('article');
    card.className = 'internship-card';
    card.dataset.jobId = job._id;
    if (job.imageUrl) {
      const image = document.createElement('img');
      image.src = job.imageUrl;
      image.alt = `${job.title} internship`;
      image.loading = 'lazy';
      image.onerror = () => image.remove();
      card.append(image);
    }
    const row = document.createElement('div');
    row.className = 'job-row';
    const info = document.createElement('div');
    const title = document.createElement('h3');
    title.className = 'job-title';
    title.textContent = job.title;
    const meta = document.createElement('p');
    meta.className = 'job-meta';
    meta.textContent = `${job.companyId?.companyName || 'Company'} · ${job.location} · ${job.workMode} · ${job.compensationText || 'Stipend not specified'}`;
    const score = document.createElement('span');
    score.className = 'match-score';
    score.textContent = `${match.matchScore}% match`;
    info.append(title, meta);
    row.append(info, score);
    const explanation = document.createElement('p');
    explanation.className = 'job-meta';
    explanation.textContent = match.matchReason;
    const actions = document.createElement('div');
    actions.className = 'internship-actions';
    const view = document.createElement('button');
    view.className = 'button small';
    view.type = 'button';
    view.textContent = 'View details';
    view.addEventListener('click', () => renderDetail(match));
    const registeredEmployerListing = job.hasRegisteredEmployer === true;
    const apply = document.createElement('button');
    apply.className = 'button small';
    apply.type = 'button';
    apply.textContent = 'Choose how to apply';
    apply.addEventListener('click', () => renderDetail(match));
    const listingUrl = (() => {
      try {
        const url = new URL(job.sourceUrl || '');
        return ['http:', 'https:'].includes(url.protocol) ? url.href : '';
      } catch (error) { return ''; }
    })();
    if (listingUrl) {
      const website = document.createElement('a');
      website.className = 'button small secondary';
      website.href = listingUrl;
      website.target = '_blank';
      website.rel = 'noopener noreferrer';
      website.textContent = 'Visit internship website';
      actions.append(website);
    }
    const save = document.createElement('button');
    save.className = 'button small';
    save.type = 'button';
    save.textContent = savedIds.has(String(job._id)) ? 'Saved' : 'Save role';
    save.addEventListener('click', async () => {
      try {
        if (savedIds.has(String(job._id))) await request(`../../api/student/saved/${job._id}`, { method: 'DELETE' });
        else await request(`../../api/student/saved/${job._id}`, { method: 'POST' });
        window.location.reload();
      } catch (error) { window.alert(error.message); }
    });
    actions.append(view);
    if (registeredEmployerListing) actions.append(apply);
    actions.append(save);
    card.append(row, explanation, actions);
    list.append(card);
  });

  document.getElementById('detail-apply').addEventListener('click', async () => {
    if (!selectedMatch || selectedMatch.internshipId.hasRegisteredEmployer !== true || appliedIds.has(String(selectedMatch.internshipId._id))) return;
    try {
      await request('../../api/student/applications', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ internshipId: selectedMatch.internshipId._id }) });
      window.location.reload();
    } catch (error) { window.alert(error.message); }
  });
  document.getElementById('detail-save').addEventListener('click', async () => {
    if (!selectedMatch) return;
    const id = selectedMatch.internshipId._id;
    try {
      if (savedIds.has(String(id))) await request(`../../api/student/saved/${id}`, { method: 'DELETE' });
      else await request(`../../api/student/saved/${id}`, { method: 'POST' });
      window.location.reload();
    } catch (error) { window.alert(error.message); }
  });
  document.getElementById('clear-profile').textContent = 'Log out';
  document.getElementById('clear-profile').addEventListener('click', async () => {
    await fetch('../../api/auth/logout', { method: 'POST', credentials: 'same-origin' });
    window.location.replace('login.html');
  });
});
