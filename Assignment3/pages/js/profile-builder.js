// profile-builder.js - Student profile form: academic details, skills, preferences.
// Wrapped in DOMContentLoaded so the HTML exists before this code runs.
document.addEventListener('DOMContentLoaded', function () {
  const activeAccount = JSON.parse(sessionStorage.getItem('internshipSeekersActiveAccount') || 'null');
  if (!activeAccount || activeAccount.role !== 'student') window.location.replace('login.html');
  const profileForm = document.getElementById('profile-form');
  const skillsList = document.getElementById('skills-list');
  const storageKey = 'internshipSeekersProfile';
  const savedProfile = JSON.parse(localStorage.getItem(storageKey) || '{}');
  const profileFields = ['first', 'last', 'email', 'university', 'degree', 'semester', 'graduation', 'experience', 'preferredLocation', 'preferredWorkMode', 'availableFrom', 'linkedin', 'github', 'portfolio'];
  profileFields.forEach((name) => {
    if (profileForm.elements[name] && savedProfile[name]) profileForm.elements[name].value = savedProfile[name];
  });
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
  skillsList.querySelectorAll('.skill-row').forEach((row, index) => {
    const skill = savedProfile.skills ? savedProfile.skills[index] : null;
    if (skill) ['category', 'name', 'level'].forEach((part, position) => row.querySelectorAll('input, select')[position].value = skill[part] || '');
  });
  if (savedProfile.skills && savedProfile.skills.length > 2) savedProfile.skills.slice(2).forEach(addSkill);
  document.getElementById('add-skill').addEventListener('click', () => addSkill());
  skillsList.addEventListener('click', (event) => {
    if (!event.target.matches('.remove-skill')) return;
    const rows = skillsList.querySelectorAll('.skill-row');
    if (rows.length === 1) rows[0].querySelectorAll('input, select').forEach((input) => input.value = '');
    else event.target.closest('.skill-row').remove();
  });
  const saveProfile = () => {
    const profile = {};
    profileFields.forEach((name) => {
      profile[name] = profileForm.elements[name] ? profileForm.elements[name].value.trim() : '';
    });
    profile.skills = Array.from(skillsList.querySelectorAll('.skill-row')).map((row) => {
      const inputs = row.querySelectorAll('input, select');
      return { category: inputs[0].value.trim(), name: inputs[1].value.trim(), level: inputs[2].value };
    }).filter((skill) => skill.category || skill.name || skill.level);
    const chosenFile = profileForm.elements.resume.files[0];
    profile.resumeName = chosenFile ? chosenFile.name : (savedProfile.resumeName || '');
    localStorage.setItem(storageKey, JSON.stringify(profile));
  };
  profileForm.addEventListener('submit', (event) => {
    event.preventDefault();
    saveProfile();
    window.location.href = 'student-dashboard.html';
  });
  document.getElementById('save-exit').addEventListener('click', saveProfile);
});
