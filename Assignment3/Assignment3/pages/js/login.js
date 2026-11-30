// login.js - Handles the login form: checks the email, password and account type.
// Wrapped in DOMContentLoaded so the HTML exists before this code runs.
document.addEventListener('DOMContentLoaded', function () {
  document.getElementById('login-form').addEventListener('submit', (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    const email = form.elements.email.value.trim().toLowerCase();
    const role = form.elements.accountType.value;
    const accountKey = role === 'student' ? 'internshipSeekersStudentAccount' : 'internshipSeekersEmployerAccount';
    const account = JSON.parse(localStorage.getItem(accountKey) || 'null');
    const message = document.getElementById('login-message');
    if (!account || account.email !== email || account.password !== form.elements.password.value) {
      message.textContent = 'Email, password, or account type is incorrect.';
      return;
    }
    sessionStorage.setItem('internshipSeekersActiveAccount', JSON.stringify({ role, email }));
    window.location.href = role === 'student' ? 'student-dashboard.html' : 'employer-dashboard.html';
  });
});
