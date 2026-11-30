// employer-register.js - Handles the employer sign-up form.
// Wrapped in DOMContentLoaded so the HTML exists before this code runs.
document.addEventListener('DOMContentLoaded', function () {
  document.getElementById('employer-register-form').addEventListener('submit', (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    const message = document.getElementById('employer-register-message');
    if (form.elements.password.value !== form.elements.confirmPassword.value) {
      message.textContent = 'Passwords do not match.';
      return;
    }
    const email = form.elements.email.value.trim().toLowerCase();
    const existing = JSON.parse(localStorage.getItem('internshipSeekersEmployerAccount') || 'null');
    if (existing && existing.email === email) {
      message.textContent = 'An account with this email already exists. Log in instead.';
      return;
    }
    const profile = {
      company: form.elements.company.value.trim(),
      contact: form.elements.contact.value.trim(),
      industry: form.elements.industry.value.trim(),
      email
    };
    localStorage.setItem('internshipSeekersEmployerProfile', JSON.stringify(profile));
    localStorage.setItem('internshipSeekersEmployerAccount', JSON.stringify({ email: profile.email, password: form.elements.password.value }));
    sessionStorage.setItem('internshipSeekersActiveAccount', JSON.stringify({ role: 'employer', email: profile.email }));
    window.location.href = 'employer-dashboard.html';
  });
});
