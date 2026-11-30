// register.js - Handles the student sign-up form.
// Wrapped in DOMContentLoaded so the HTML exists before this code runs.
document.addEventListener('DOMContentLoaded', function () {
  document.getElementById('student-register-form').addEventListener('submit', (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    const message = document.getElementById('register-message');
    if (form.elements.password.value !== form.elements.confirmPassword.value) {
      message.textContent = 'Passwords do not match.';
      return;
    }
    const email = form.elements.email.value.trim().toLowerCase();
    const existing = JSON.parse(localStorage.getItem('internshipSeekersStudentAccount') || 'null');
    if (existing && existing.email === email) {
      message.textContent = 'An account with this email already exists. Log in instead.';
      return;
    }
    const profile = JSON.parse(localStorage.getItem('internshipSeekersProfile') || '{}');
    profile.first = form.elements.first.value.trim();
    profile.last = form.elements.last.value.trim();
    profile.email = email;
    localStorage.setItem('internshipSeekersProfile', JSON.stringify(profile));
    localStorage.setItem('internshipSeekersStudentAccount', JSON.stringify({ email: profile.email, password: form.elements.password.value }));
    sessionStorage.setItem('internshipSeekersActiveAccount', JSON.stringify({ role: 'student', email: profile.email }));
    window.location.href = 'profile-builder.html';
  });
});
