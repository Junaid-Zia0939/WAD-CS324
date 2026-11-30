// Individual internship interest form validation for 010_Junaid_Zia.
// The regular expressions check a simple name, email address, and phone number.
document.addEventListener('DOMContentLoaded', function () {
  const form = document.getElementById('interest-form');
  const message = document.getElementById('form-message');
  const fullName = document.getElementById('full-name');
  const email = document.getElementById('email');
  const phone = document.getElementById('phone');
  const age = document.getElementById('age');
  const category = document.getElementById('category');
  const terms = document.getElementById('terms');
  const availabilityInputs = document.querySelectorAll('input[name="availability"]');
  const fields = form.querySelectorAll('input, select');

  const namePattern = /^[A-Za-z][A-Za-z ]{1,59}$/;
  const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  const phonePattern = /^\+?[0-9]{10,15}$/;

  function setError(field, hasError) {
    field.classList.toggle('invalid', hasError);
    return !hasError;
  }

  function validateName() {
    return setError(fullName.parentElement, !namePattern.test(fullName.value.trim()));
  }

  function validateEmail() {
    return setError(email.parentElement, !emailPattern.test(email.value.trim()));
  }

  function validatePhone() {
    const normalizedPhone = phone.value.trim().replace(/[\s()-]/g, '');
    return setError(phone.parentElement, !phonePattern.test(normalizedPhone));
  }

  function validateAge() {
    const value = Number(age.value);
    return setError(age.parentElement, age.value === '' || value < 16 || value > 35 || value % 1 !== 0);
  }

  function validateCategory() {
    return setError(category.parentElement, category.value === '');
  }

  function validateAvailability() {
    let selected = false;
    availabilityInputs.forEach(function (input) {
      if (input.checked) {
        selected = true;
      }
    });
    return setError(document.getElementById('availability-group'), !selected);
  }

  function validateTerms() {
    return setError(terms.parentElement, !terms.checked);
  }

  fields.forEach(function (field) {
    field.addEventListener('focus', function () {
      field.parentElement.classList.remove('invalid');
    });
  });

  fullName.addEventListener('blur', validateName);
  email.addEventListener('blur', validateEmail);
  phone.addEventListener('blur', validatePhone);
  age.addEventListener('blur', validateAge);

  category.addEventListener('change', validateCategory);
  terms.addEventListener('change', validateTerms);
  availabilityInputs.forEach(function (input) {
    input.addEventListener('change', validateAvailability);
  });

  form.addEventListener('submit', function (event) {
    event.preventDefault();
    // Run every check so the user sees all field errors in one submit attempt.
    const nameIsValid = validateName();
    const emailIsValid = validateEmail();
    const phoneIsValid = validatePhone();
    const ageIsValid = validateAge();
    const categoryIsValid = validateCategory();
    const availabilityIsValid = validateAvailability();
    const termsAreValid = validateTerms();
    const isValid = nameIsValid && emailIsValid && phoneIsValid && ageIsValid &&
      categoryIsValid && availabilityIsValid && termsAreValid;

    if (!isValid) {
      message.textContent = 'Please correct the highlighted fields and try again.';
      message.classList.add('error');
      alert('Please complete the form with valid information.');
      return;
    }

    message.textContent = 'Thank you. Your internship interest form is complete.';
    message.classList.remove('error');
    alert('Your internship interest form is valid.');
  });
});
