document.addEventListener('DOMContentLoaded', function () {
  document.getElementById('login-form').addEventListener('submit', (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    const email = form.elements.email.value.trim().toLowerCase();
    const role = form.dataset.role || form.elements.accountType.value;
    const message = document.getElementById('login-message');
    message.textContent = 'Signing in…';
    fetch('../../api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'same-origin',
      body: JSON.stringify({ role, email, password: form.elements.password.value })
    }).then(async (response) => {
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Sign in failed.');
      if (role === 'student') window.location.href = 'student-dashboard.html';
      else if (role === 'employer') window.location.href = 'employer-dashboard.html';
      else window.location.href = 'admin-dashboard.html';
    }).catch((error) => {
      message.textContent = error.message || 'Could not reach the server. Please try again.';
    });
  });
});
