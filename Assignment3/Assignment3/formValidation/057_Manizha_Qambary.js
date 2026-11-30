// Individual internship application validation for 057_Manizha_Qambary.
document.addEventListener('DOMContentLoaded', function () {
  const form = document.getElementById('application-form');
  const message = document.getElementById('form-message');
  const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  const phonePattern = /^03[0-9]{9}$/;
  const controls = form.querySelectorAll('input:not([type="radio"]), select');
  const radioButtons = form.querySelectorAll('input[type="radio"]');
  const radioField = document.getElementById('work-mode-field');

  function showError(field, hasError) {
    const fieldBox = field.closest('.manizha-form-field');
    fieldBox.classList.toggle('invalid', hasError);
    return !hasError;
  }

  function checkField(field) {
    const value = field.value.trim();
    let valid = true;

    if (field.name === 'fullName') {
      valid = value !== '';
    } else if (field.name === 'email') {
      valid = value !== '' && emailPattern.test(value);
    } else if (field.name === 'phone') {
      valid = phonePattern.test(value);
    } else if (field.name === 'semester') {
      const semester = Number(field.value);
      valid = field.value !== '' && semester >= 1 && semester <= 8 && semester % 1 === 0;
    } else if (field.name === 'fieldOfStudy') {
      valid = field.value !== '';
    } else if (field.name === 'agree') {
      valid = field.checked;
    }

    showError(field, !valid);
    return valid;
  }

  function checkWorkMode() {
    let chosen = false;
    radioButtons.forEach(function (radio) {
      if (radio.checked) {
        chosen = true;
      }
    });
    radioField.classList.toggle('invalid', !chosen);
    return chosen;
  }

  controls.forEach(function (field) {
    field.addEventListener('focus', function () {
      field.closest('.manizha-form-field').classList.remove('invalid');
      message.textContent = '';
      message.classList.remove('error');
    });
    field.addEventListener('blur', function () {
      checkField(field);
    });
    field.addEventListener('change', function () {
      checkField(field);
    });
  });

  radioButtons.forEach(function (radio) {
    radio.addEventListener('change', checkWorkMode);
  });

  form.addEventListener('submit', function (event) {
    event.preventDefault();
    let allValid = true;

    controls.forEach(function (field) {
      if (!checkField(field)) {
        allValid = false;
      }
    });
    if (!checkWorkMode()) {
      allValid = false;
    }

    if (!allValid) {
      message.textContent = 'Please fix the highlighted fields and try again.';
      message.classList.add('error');
      alert('Please complete the form correctly before submitting.');
      return;
    }

    message.textContent = 'Thanks! Your internship application details are ready.';
    message.classList.remove('error');
    alert('Application submitted successfully!');
    form.reset();
    form.querySelectorAll('.invalid').forEach(function (field) {
      field.classList.remove('invalid');
    });
  });
});
