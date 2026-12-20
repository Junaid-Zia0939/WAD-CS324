document.addEventListener('DOMContentLoaded', function () {
  document.getElementById('employer-register-form').addEventListener('submit', (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    const message = document.getElementById('employer-register-message');
    if (form.elements.password.value !== form.elements.confirmPassword.value) {
      message.textContent = 'Passwords do not match.';
      return;
    }

    message.textContent = 'Creating your company account…';
    fetch('../../api/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'same-origin',
      body: JSON.stringify({
        role: 'employer',
        companyName: form.elements.company.value.trim(),
        contactFirstName: form.elements.contactFirst.value.trim(),
        contactLastName: form.elements.contactLast.value.trim(),
        industry: form.elements.industry.value.trim(),
        email: form.elements.email.value.trim().toLowerCase(),
        password: form.elements.password.value
      })
    }).then(async (response) => {
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Could not create the company account.');
      window.location.href = 'employer-dashboard.html';
    }).catch((error) => { message.textContent = error.message; });
  });
});
