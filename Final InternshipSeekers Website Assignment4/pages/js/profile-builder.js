document.addEventListener('DOMContentLoaded', function () {
  const profileForm = document.getElementById('profile-form');
  const skillsList = document.getElementById('skills-list');
  let savedProfile = {};
  const profileFields = ['first', 'last', 'email', 'university', 'degree', 'semester', 'cgpa', 'graduation', 'experience', 'preferredLocation', 'preferredWorkMode', 'availableFrom', 'minimumMonthlyStipend', 'preferredRoles', 'linkedin', 'github', 'portfolio'];
  const loadProfile = async () => {
    const response = await fetch('../../api/student/profile', { credentials: 'same-origin' });
    const result = await response.json();
    if (!response.ok) {
      if (response.status === 401) window.location.replace('login.html');
      throw new Error(result.error || 'Could not load your profile.');
    }
    savedProfile = result.profile || {};
    profileFields.forEach((name) => {
      const modelName = ({ first: 'firstName', last: 'lastName', graduation: 'graduationMonth', linkedin: 'linkedinUrl', github: 'githubUrl', portfolio: 'portfolioUrl' })[name] || name;
      if (profileForm.elements[name] && savedProfile[modelName] !== undefined && savedProfile[modelName] !== null) profileForm.elements[name].value = savedProfile[modelName];
    });
    if (profileForm.elements.email) profileForm.elements.email.value = savedProfile.email || '';
    const skills = savedProfile.skills || [];
    skillsList.querySelectorAll('.skill-row').forEach((row, index) => {
      const skill = skills[index];
      if (skill) ['category', 'name', 'level'].forEach((part, position) => row.querySelectorAll('input, select')[position].value = skill[part] ?? '');
    });
    if (skills.length > 2) skills.slice(2).forEach(addSkill);
  };
  const addSkill = (skill = {}) => {
    const row = skillsList.querySelector('.skill-row').cloneNode(true);
    const index = skillsList.querySelectorAll('.skill-row').length;
    row.querySelectorAll('input, select').forEach((input, position) => {
      const part = ['category', 'name', 'level'][position];
      input.id = `${['category', 'skill', 'level'][position]}-${index + 1}`;
      input.name = `skills[${index}][${part}]`;
      input.value = skill[part] || '';
      input.previousElementSibling.htmlFor = input.id;
    });
    skillsList.append(row);
  };
  document.getElementById('add-skill').addEventListener('click', () => addSkill());
  skillsList.addEventListener('click', (event) => {
    if (!event.target.matches('.remove-skill')) return;
    const rows = skillsList.querySelectorAll('.skill-row');
    if (rows.length === 1) rows[0].querySelectorAll('input, select').forEach((input) => input.value = '');
    else event.target.closest('.skill-row').remove();
  });
  const saveProfile = async () => {
    const profile = {};
    profileFields.forEach((name) => {
      const field = profileForm.elements[name];
      profile[name] = field ? (field.type === 'number' ? (field.value === '' ? null : Number(field.value)) : field.value.trim()) : '';
    });
    const payload = {
      firstName: profile.first,
      lastName: profile.last,
      university: profile.university,
      degree: profile.degree,
      semester: profile.semester,
      cgpa: profile.cgpa,
      graduationMonth: profile.graduation,
      experience: profile.experience,
      preferredLocation: profile.preferredLocation,
      preferredWorkMode: profile.preferredWorkMode,
      availableFrom: profile.availableFrom,
      minimumMonthlyStipend: profile.minimumMonthlyStipend,
      preferredRoles: String(profile.preferredRoles || '').split(',').map((role) => role.trim()).filter(Boolean),
      linkedinUrl: profile.linkedin,
      githubUrl: profile.github,
      portfolioUrl: profile.portfolio,
      skills: Array.from(skillsList.querySelectorAll('.skill-row')).map((row) => {
      const inputs = row.querySelectorAll('input, select');
      return { category: inputs[0].value.trim(), name: inputs[1].value.trim(), level: inputs[2].value === '' ? 1 : Number(inputs[2].value) };
      }).filter((skill) => skill.name),
      resumeName: profileForm.elements.resume.files[0]?.name || savedProfile.resumeName || ''
    };
    const response = await fetch('../../api/student/profile', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'same-origin',
      body: JSON.stringify(payload)
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || 'Could not save your profile.');
    savedProfile = result.profile;
  };
  profileForm.addEventListener('submit', (event) => {
    event.preventDefault();
    saveProfile().then(() => { window.location.href = 'student-dashboard.html'; }).catch((error) => window.alert(error.message));
  });
  document.getElementById('save-exit').addEventListener('click', (event) => {
    event.preventDefault();
    saveProfile().then(() => { window.location.href = 'student-dashboard.html'; }).catch((error) => window.alert(error.message));
  });
  loadProfile().catch((error) => {
    if (!error.message.includes('log in')) window.alert(error.message);
  });
});
