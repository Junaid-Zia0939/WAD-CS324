document.addEventListener('DOMContentLoaded', function () {
  const form = document.getElementById('register-form');
  const typeSelect = form.elements.accountType;
  const studentFields = document.getElementById('student-fields');
  const employerFields = document.getElementById('employer-fields');
  const message = document.getElementById('register-message');

  function updateAccountFields() {
    const isStudent = typeSelect.value === 'student';
    studentFields.hidden = !isStudent;
    employerFields.hidden = isStudent;
    studentFields.querySelectorAll('input').forEach((input) => { input.disabled = !isStudent; });
    employerFields.querySelectorAll('input').forEach((input) => { input.disabled = isStudent; });
    document.getElementById('student-first').required = isStudent;
    document.getElementById('student-last').required = isStudent;
    document.getElementById('company').required = !isStudent;
    document.getElementById('contact-first').required = !isStudent;
    document.getElementById('contact-last').required = !isStudent;
    document.getElementById('industry').required = !isStudent;
    document.getElementById('email-label').textContent = isStudent ? 'University Email Address' : 'Work Email Address';
    document.getElementById('signup-email').placeholder = isStudent ? 'name@university.edu' : 'name@company.com';
    document.getElementById('student-register-title').textContent = isStudent ? 'Create a Student Account' : 'Create an Employer Account';
    document.getElementById('register-subtitle').textContent = isStudent
      ? 'Start building your profile and finding internship opportunities.'
      : 'Create a company account to share internship opportunities.';
    document.getElementById('register-submit').textContent = isStudent ? 'Continue to Profile Setup' : 'Create Employer Account';
    message.textContent = '';
  }

  typeSelect.addEventListener('change', updateAccountFields);
  updateAccountFields();

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (form.elements.password.value !== form.elements.confirmPassword.value) {
      message.textContent = 'Passwords do not match.';
      return;
    }

    const role = typeSelect.value;
    const payload = role === 'student'
      ? {
          role,
          firstName: form.elements.first.value.trim(),
          lastName: form.elements.last.value.trim(),
          email: form.elements.email.value.trim().toLowerCase(),
          password: form.elements.password.value
        }
      : {
          role,
          companyName: form.elements.company.value.trim(),
          contactFirstName: form.elements.contactFirst.value.trim(),
          contactLastName: form.elements.contactLast.value.trim(),
          industry: form.elements.industry.value.trim(),
          email: form.elements.email.value.trim().toLowerCase(),
          password: form.elements.password.value
        };

    message.textContent = 'Creating your account…';
    try {
      const response = await fetch('../../api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify(payload)
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Could not create the account.');
      window.location.href = role === 'student' ? 'profile-builder.html' : 'employer-dashboard.html';
    } catch (error) {
      message.textContent = error.message || 'Could not reach the server. Please try again.';
    }
  });
});
