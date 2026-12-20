document.addEventListener('DOMContentLoaded', function () {
  const root = document.body.dataset.root || '../../';
  const page = document.body.dataset.page;
  const token = new URLSearchParams(window.location.hash.slice(1)).get('token')
    || new URLSearchParams(window.location.search).get('token');

  async function send(url, body) {
    const response = await fetch(root + url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'same-origin',
      body: JSON.stringify(body)
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || 'Request could not be completed.');
    return result;
  }

  if (page === 'forgot-password') {
    document.getElementById('forgot-password-form').addEventListener('submit', async (event) => {
      event.preventDefault();
      const form = event.currentTarget;
      const message = document.getElementById('forgot-password-message');
      const button = form.querySelector('button[type="submit"]');
      button.disabled = true;
      message.textContent = 'Requesting reset link…';
      try {
        const result = await send('api/auth/forgot-password', {
          role: form.elements.role.value,
          email: form.elements.email.value.trim().toLowerCase()
        });
        message.textContent = result.message;
      } catch (error) { message.textContent = error.message; }
      finally { button.disabled = false; }
    });
  }

  if (page === 'reset-password') {
    const form = document.getElementById('reset-password-form');
    const message = document.getElementById('reset-password-message');
    if (!token) {
      form.querySelectorAll('input, button').forEach((control) => { control.disabled = true; });
      message.textContent = 'This reset link is missing or invalid. Request a new link.';
      return;
    }
    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      if (form.elements.newPassword.value !== form.elements.confirmPassword.value) {
        message.textContent = 'Passwords do not match.';
        return;
      }
      const button = form.querySelector('button[type="submit"]');
      button.disabled = true;
      message.textContent = 'Updating password…';
      try {
        const result = await send('api/auth/reset-password', { token, newPassword: form.elements.newPassword.value });
        message.textContent = result.message;
        form.reset();
      } catch (error) { message.textContent = error.message; }
      finally { button.disabled = false; }
    });
  }

  if (page === 'change-password') {
    const form = document.getElementById('change-password-form');
    const message = document.getElementById('change-password-message');
    const signInPage = new URLSearchParams(window.location.search).get('role') === 'admin' ? 'admin-login.html' : 'login.html';
    fetch(root + 'api/auth/me', { credentials: 'same-origin' }).then((response) => {
      if (!response.ok) window.location.replace(signInPage);
    }).catch(() => window.location.replace(signInPage));
    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      if (form.elements.newPassword.value !== form.elements.confirmPassword.value) {
        message.textContent = 'Passwords do not match.';
        return;
      }
      const button = form.querySelector('button[type="submit"]');
      button.disabled = true;
      message.textContent = 'Updating password…';
      try {
        const result = await send('api/auth/change-password', {
          currentPassword: form.elements.currentPassword.value,
          newPassword: form.elements.newPassword.value
        });
        message.textContent = `${result.message} Please sign in again.`;
        form.reset();
        await fetch(root + 'api/auth/logout', { method: 'POST', credentials: 'same-origin' });
      } catch (error) { message.textContent = error.message; }
      finally { button.disabled = false; }
    });
  }
});
