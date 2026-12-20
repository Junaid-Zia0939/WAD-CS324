document.addEventListener('DOMContentLoaded', async function () {
  const root = document.body.dataset.root || '../../';
  const matchingButton = document.getElementById('run-matching');
  const pipelineButton = document.getElementById('run-pipeline');
  const matchingStatus = document.getElementById('matching-status');
  const pipelineStatus = document.getElementById('pipeline-status');
  const adStatus = document.getElementById('advertisement-status');
  const adContainer = document.getElementById('advertisement-requests');
  const adFilter = document.getElementById('ad-status-filter');
  const liveAdvertisementList = document.getElementById('live-advertisement-list');
  const liveAdvertisementStatus = document.getElementById('live-advertisement-status');
  const externalAdForm = document.getElementById('external-ad-form');
  const externalAdFormPanel = document.getElementById('external-ad-form-panel');
  const openExternalAdForm = document.getElementById('open-external-ad-form');
  const externalAdStatus = document.getElementById('external-ad-status');
  const externalAdList = document.getElementById('external-ad-list');
  const advertisementPricingForm = document.getElementById('advertisement-pricing-form');
  const advertisementPricingStatus = document.getElementById('advertisement-pricing-status');
  const accountsStatus = document.getElementById('accounts-status');
  const accountsContainer = document.getElementById('managed-accounts');
  const accountsDialog = document.getElementById('accounts-dialog');
  const accountTypeFilter = document.getElementById('account-type-filter');
  const accountSearch = document.getElementById('account-search');
  const passwordDialog = document.getElementById('reset-password-dialog');
  const passwordForm = document.getElementById('reset-password-form');
  const passwordStatus = document.getElementById('reset-password-status');
  let selectedAccount = null;
  let adPlans = [];

  async function api(url, options = {}) {
    const response = await fetch(root + url, { credentials: 'same-origin', ...options });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || `Request failed (${response.status}).`);
    return result;
  }

  try {
    const accountResponse = await fetch(root + 'api/auth/me', { credentials: 'same-origin' });
    const account = accountResponse.ok ? await accountResponse.json() : null;
    if (!account || account.role !== 'admin') {
      window.location.replace('admin-login.html');
      return;
    }
  } catch (error) {
    window.location.replace('admin-login.html');
    return;
  }

  matchingButton.addEventListener('click', async () => {
    matchingButton.disabled = true;
    matchingStatus.textContent = 'Refreshing matches…';
    try {
      const summary = await api('api/cron/match-nightly', { method: 'POST' });
      matchingStatus.textContent = `Done. ${summary.pairsProcessed} student/internship pairs processed across ${summary.studentsProcessed} students and ${summary.internshipsProcessed} internships.`;
    } catch (error) {
      matchingStatus.textContent = error.message;
    } finally { matchingButton.disabled = false; }
  });

  pipelineButton.addEventListener('click', async () => {
    pipelineButton.disabled = true;
    pipelineStatus.textContent = 'Discovering and processing data…';
    try {
      const summary = await api('api/cron/nightly-pipeline');
      pipelineStatus.textContent = JSON.stringify(summary, null, 2);
    } catch (error) {
      pipelineStatus.textContent = error.message;
    } finally { pipelineButton.disabled = false; }
  });

  async function loadAdvertisementRequests() {
    adStatus.textContent = 'Loading advertisement requests…';
    adContainer.replaceChildren();
    try {
      const { requests } = await api(`api/admin/advertisement-requests?status=${encodeURIComponent(adFilter.value)}`);
      if (!requests.length) {
        adStatus.textContent = 'No advertisement requests for this filter.';
        return;
      }
      adStatus.textContent = `${requests.length} request(s). Open and verify each uploaded receipt before approval.`;
      requests.forEach((job) => {
        const card = document.createElement('article');
        card.className = 'candidate-card card';
        const title = document.createElement('h3');
        title.textContent = job.title;
        const company = document.createElement('p');
        company.className = 'muted';
        company.textContent = job.companyId?.companyName || 'Company';
        const reference = document.createElement('p');
        reference.textContent = `Payment reference: ${job.adPaymentReference || 'Not provided'}`;
        const receiptLink = document.createElement('a');
        receiptLink.href = `${root}api/admin/advertisement-requests/${encodeURIComponent(job._id)}/receipt`;
        receiptLink.target = '_blank';
        receiptLink.rel = 'noopener noreferrer';
        receiptLink.textContent = job.adPaymentReceipt?.mimeType
          ? `Review payment receipt (${job.adPaymentReceipt.originalName || job.adPaymentReceipt.mimeType})`
          : 'Receipt missing';
        const details = document.createElement('p');
        details.className = 'job-meta';
        details.textContent = [job.location, job.workMode, job.compensationText,
          job.adDurationDays ? `Ad duration: ${job.adDurationDays} days` : '',
          job.adPrice != null ? `Requested rate: ${job.adCurrency || 'PKR'} ${Number(job.adPrice).toLocaleString()}` : '',
          `Status: ${job.adStatus}`].filter(Boolean).join(' · ');
        card.append(title, company, reference, receiptLink, details);

        if (job.adRejectionReason) {
          const rejection = document.createElement('p');
          rejection.textContent = `Previous rejection reason: ${job.adRejectionReason}`;
          card.append(rejection);
        }

        const actions = document.createElement('div');
        actions.className = 'internship-actions';
        if (job.adStatus === 'pending') {
          const hasSavedPackage = [7, 14, 30].includes(Number(job.adDurationDays)) && Number(job.adPrice) > 0;
          let packageSelect = null;
          if (!hasSavedPackage && adPlans.length) {
            packageSelect = document.createElement('select');
            packageSelect.setAttribute('aria-label', `Package to apply to ${job.title}`);
            const placeholder = document.createElement('option');
            placeholder.value = '';
            placeholder.textContent = 'Choose package for this request';
            placeholder.disabled = true;
            placeholder.selected = true;
            packageSelect.append(placeholder);
            adPlans.forEach((plan) => {
              const option = document.createElement('option');
              option.value = String(plan.durationDays);
              option.textContent = `Set package: ${plan.durationDays} days · PKR ${Number(plan.price).toLocaleString()}`;
              packageSelect.append(option);
            });
            actions.append(packageSelect);
          }
          const approve = document.createElement('button');
          approve.type = 'button';
          approve.className = 'button small';
          approve.textContent = !job.adPaymentReceipt?.mimeType ? 'Receipt required before approval'
            : hasSavedPackage || packageSelect ? 'Approve after receipt review' : 'Set a package to approve';
          approve.disabled = !job.adPaymentReceipt?.mimeType || (!hasSavedPackage && !packageSelect);
          if (packageSelect) packageSelect.addEventListener('change', () => {
            approve.disabled = !job.adPaymentReceipt?.mimeType || !packageSelect.value;
          });
          approve.addEventListener('click', () => reviewAd(job._id, {
            action: 'approve',
            ...(!hasSavedPackage && packageSelect ? { durationDays: Number(packageSelect.value) } : {})
          }));
          const reject = document.createElement('button');
          reject.type = 'button';
          reject.className = 'button small secondary';
          reject.textContent = 'Reject request';
          reject.addEventListener('click', () => {
            const reason = window.prompt('Reason for rejecting this paid advertisement request:');
            if (reason && reason.trim()) reviewAd(job._id, { action: 'reject', reason: reason.trim() });
          });
          actions.append(approve, reject);
        } else if (job.adStatus === 'approved') {
          const feature = document.createElement('button');
          feature.type = 'button';
          feature.className = 'button small';
          feature.textContent = job.isFeatured ? 'Remove from advertisement panel' : 'Feature in advertisement panel';
          feature.addEventListener('click', async () => {
            try {
              await api(`api/admin/advertisements/${encodeURIComponent(job._id)}/feature`, {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ isFeatured: !job.isFeatured })
              });
              await loadAdvertisementRequests();
            } catch (error) { adStatus.textContent = error.message; }
          });
          actions.append(feature);
        }
        if (actions.childElementCount) card.append(actions);
        adContainer.append(card);
      });
    } catch (error) { adStatus.textContent = error.message; }
  }

  async function loadExternalAdvertisements() {
    externalAdList.replaceChildren();
    externalAdStatus.textContent = 'Loading external advertisements…';
    try {
      const { advertisements } = await api('api/admin/external-advertisements');
      if (!advertisements.length) {
        externalAdStatus.textContent = 'No external advertisements have been added.';
        return;
      }
      externalAdStatus.textContent = `${advertisements.filter((ad) => ad.isActive).length} active advertisement(s).`;
      advertisements.forEach((ad) => {
        const card = document.createElement('article');
        card.className = 'candidate-card card';
        const title = document.createElement('h3');
        title.textContent = ad.title;
        const advertiser = document.createElement('p');
        advertiser.className = 'muted';
        advertiser.textContent = `${ad.advertiserName} · ${ad.isActive ? 'Active' : 'Removed'}`;
        const description = document.createElement('p');
        description.textContent = ad.description || 'No description provided.';
        const destination = document.createElement('p');
        destination.className = 'job-meta';
        destination.textContent = ad.destinationUrl;
        const actions = document.createElement('div');
        actions.className = 'internship-actions';
        if (ad.isActive) {
          const remove = document.createElement('button');
          remove.type = 'button';
          remove.className = 'button small secondary';
          remove.textContent = 'Remove advertisement';
          remove.addEventListener('click', async () => {
            if (!window.confirm(`Remove the ${ad.advertiserName} advertisement from the home page?`)) return;
            try {
              await api(`api/admin/external-advertisements/${encodeURIComponent(ad._id)}`, { method: 'DELETE' });
              await loadExternalAdvertisements();
            } catch (error) { externalAdStatus.textContent = error.message; }
          });
          actions.append(remove);
        }
        card.append(title, advertiser, description, destination, actions);
        externalAdList.append(card);
      });
    } catch (error) { externalAdStatus.textContent = error.message; }
  }

  async function loadLiveAdvertisements() {
    liveAdvertisementStatus.textContent = 'Loading current site advertisements…';
    liveAdvertisementList.replaceChildren();
    try {
      const { internships, externalAdvertisements } = await api('api/admin/featured-advertisements');
      const total = internships.length + externalAdvertisements.length;
      if (!total) {
        liveAdvertisementStatus.textContent = 'There are no currently active featured ads on the site.';
        return;
      }
      liveAdvertisementStatus.textContent = `${total} active ad(s): ${internships.length} featured internship(s), ${externalAdvertisements.length} external ad(s).`;
      const addCard = (titleText, subtitleText, detailText, onRemove, linkUrl = '') => {
        const card = document.createElement('article');
        card.className = 'candidate-card card';
        const title = document.createElement('h3');
        title.textContent = titleText;
        const subtitle = document.createElement('p');
        subtitle.className = 'muted';
        subtitle.textContent = subtitleText;
        const details = document.createElement('p');
        details.className = 'job-meta';
        details.textContent = detailText;
        card.append(title, subtitle, details);
        if (linkUrl) {
          const link = document.createElement('a');
          link.href = linkUrl;
          link.target = '_blank';
          link.rel = 'noopener noreferrer';
          link.textContent = 'Open destination';
          card.append(link);
        }
        const actions = document.createElement('div');
        actions.className = 'internship-actions';
        const remove = document.createElement('button');
        remove.type = 'button';
        remove.className = 'button small secondary';
        remove.textContent = 'Remove from home page';
        remove.addEventListener('click', async () => {
          if (!window.confirm(`Remove “${titleText}” from the home page advertisement panel?`)) return;
          remove.disabled = true;
          try {
            await onRemove();
            await Promise.all([loadLiveAdvertisements(), loadAdvertisementRequests(), loadExternalAdvertisements()]);
          } catch (error) {
            liveAdvertisementStatus.textContent = error.message;
            remove.disabled = false;
          }
        });
        actions.append(remove);
        card.append(actions);
        liveAdvertisementList.append(card);
      };
      internships.forEach((job) => addCard(
        job.title,
        `${job.companyId?.companyName || 'Company'} · Featured internship`,
        [job.location, job.workMode, job.adDurationDays ? `${job.adDurationDays} days` : '', job.adPrice != null ? `${job.adCurrency || 'PKR'} ${Number(job.adPrice).toLocaleString()}` : '', job.adExpiresAt ? `Ends ${new Date(job.adExpiresAt).toLocaleDateString()}` : 'No expiry'].filter(Boolean).join(' · '),
        () => api(`api/admin/advertisements/${encodeURIComponent(job._id)}/feature`, {
          method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ isFeatured: false })
        }),
        job.sourceUrl
      ));
      externalAdvertisements.forEach((ad) => addCard(
        ad.title,
        `${ad.advertiserName} · External advertisement`,
        [ad.startsAt ? `Starts ${new Date(ad.startsAt).toLocaleDateString()}` : '', ad.endsAt ? `Ends ${new Date(ad.endsAt).toLocaleDateString()}` : 'No expiry'].filter(Boolean).join(' · '),
        () => api(`api/admin/external-advertisements/${encodeURIComponent(ad._id)}`, { method: 'DELETE' }),
        ad.destinationUrl
      ));
    } catch (error) { liveAdvertisementStatus.textContent = error.message; }
  }

  async function loadAdvertisementPricing() {
    advertisementPricingStatus.textContent = 'Loading advertisement rates…';
    try {
      const pricing = await api('api/admin/advertisement-pricing');
      adPlans = pricing.plans || [];
      for (const days of [7, 14, 30]) {
        advertisementPricingForm.elements[`rate${days}Days`].value = pricing.rates?.[days] ?? '';
      }
      advertisementPricingForm.elements.contactEmail.value = pricing.contactEmail || '';
      advertisementPricingStatus.textContent = pricing.plans?.length
        ? 'Current rates are visible on the home page and employer dashboard.'
        : 'No duration rates are currently offered. Set one or more rates to publish packages.';
    } catch (error) { advertisementPricingStatus.textContent = error.message; }
  }

  async function saveAdvertisementPricing(values) {
    advertisementPricingStatus.textContent = 'Saving advertisement rates…';
    const button = advertisementPricingForm.querySelector('button[type="submit"]');
    button.disabled = true;
    try {
      const result = await api('api/admin/advertisement-pricing', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(values)
      });
      advertisementPricingStatus.textContent = result.message;
      for (const days of [7, 14, 30]) {
        advertisementPricingForm.elements[`rate${days}Days`].value = result.rates?.[days] ?? '';
      }
      advertisementPricingForm.elements.contactEmail.value = result.contactEmail || '';
    } catch (error) { advertisementPricingStatus.textContent = error.message; }
    finally { button.disabled = false; }
  }

  async function reviewAd(internshipId, body) {
    try {
      await api(`api/admin/advertisement-requests/${encodeURIComponent(internshipId)}/review`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body)
      });
      await Promise.all([loadAdvertisementRequests(), loadLiveAdvertisements()]);
    } catch (error) { adStatus.textContent = error.message; }
  }

  async function loadAccounts() {
    accountsStatus.textContent = 'Loading accounts…';
    accountsContainer.replaceChildren();
    try {
      const query = new URLSearchParams({ type: accountTypeFilter.value, search: accountSearch.value.trim() });
      const { accounts } = await api(`api/admin/accounts?${query.toString()}`);
      if (!accounts.length) {
        accountsStatus.textContent = 'No accounts found for this filter.';
        return;
      }
      accountsStatus.textContent = `${accounts.length} account(s). Passwords are never returned by this endpoint.`;
      accounts.forEach((account) => {
        const card = document.createElement('article');
        card.className = 'candidate-card card';
        const title = document.createElement('h3');
        title.textContent = account.displayName || account.email;
        const summary = document.createElement('p');
        summary.className = 'muted';
        summary.textContent = [account.type === 'student' ? 'Student' : 'Employer', account.email, account.isActive ? 'Active' : 'Inactive'].join(' · ');
        const details = document.createElement('p');
        details.textContent = account.type === 'student'
          ? [account.degree, account.university, account.semester ? `Semester ${account.semester}` : ''].filter(Boolean).join(' · ') || 'No profile details added'
          : [account.contactName, account.industry, account.location].filter(Boolean).join(' · ') || 'No company details added';
        const actions = document.createElement('div');
        actions.className = 'internship-actions';
        const reset = document.createElement('button');
        reset.className = 'button small';
        reset.type = 'button';
        reset.textContent = 'Set new password';
        reset.addEventListener('click', () => {
          selectedAccount = account;
          document.getElementById('reset-password-account').textContent = `${account.displayName || account.email} (${account.email})`;
          passwordStatus.textContent = '';
          passwordForm.reset();
          passwordDialog.showModal();
          document.getElementById('new-account-password').focus();
        });
        const remove = document.createElement('button');
        remove.className = 'button small secondary';
        remove.type = 'button';
        remove.textContent = 'Delete account';
        remove.addEventListener('click', async () => {
          const confirmed = window.confirm(`Permanently delete ${account.displayName || account.email} and linked ${account.type === 'student' ? 'matches, applications, and saved internships' : 'internships, matches, applications, and saved records'}?`);
          if (!confirmed) return;
          try {
            await api(`api/admin/accounts/${account.type}/${encodeURIComponent(account.id)}`, { method: 'DELETE' });
            await loadAccounts();
          } catch (error) { accountsStatus.textContent = error.message; }
        });
        actions.append(reset, remove);
        card.append(title, summary, details, actions);
        accountsContainer.append(card);
      });
    } catch (error) { accountsStatus.textContent = error.message; }
  }

  document.getElementById('open-account-manager').addEventListener('click', () => {
    accountsDialog.showModal();
    loadAccounts();
    accountSearch.focus();
  });
  document.getElementById('close-account-manager').addEventListener('click', () => accountsDialog.close());
  accountsDialog.addEventListener('click', (event) => {
    if (event.target === accountsDialog) accountsDialog.close();
  });
  document.getElementById('reload-accounts').addEventListener('click', loadAccounts);
  document.getElementById('refresh-live-advertisements').addEventListener('click', loadLiveAdvertisements);
  accountTypeFilter.addEventListener('change', loadAccounts);
  let accountSearchTimer;
  accountSearch.addEventListener('input', () => {
    window.clearTimeout(accountSearchTimer);
    accountSearchTimer = window.setTimeout(loadAccounts, 250);
  });
  passwordForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (!selectedAccount) return;
    const password = document.getElementById('new-account-password').value;
    const confirmPassword = document.getElementById('confirm-account-password').value;
    if (password !== confirmPassword) {
      passwordStatus.textContent = 'Passwords do not match.';
      return;
    }
    const saveButton = document.getElementById('save-account-password');
    saveButton.disabled = true;
    passwordStatus.textContent = 'Updating password…';
    try {
      await api(`api/admin/accounts/${selectedAccount.type}/${encodeURIComponent(selectedAccount.id)}/password`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password })
      });
      passwordDialog.close();
      accountsStatus.textContent = `Password updated for ${selectedAccount.email}.`;
    } catch (error) { passwordStatus.textContent = error.message; }
    finally { saveButton.disabled = false; }
  });
  document.getElementById('cancel-password-reset').addEventListener('click', () => passwordDialog.close());
  advertisementPricingForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    const values = {};
    for (const days of [7, 14, 30]) {
      const value = advertisementPricingForm.elements[`rate${days}Days`].value;
      values[`rate${days}Days`] = value === '' ? null : Number(value);
    }
    values.contactEmail = advertisementPricingForm.elements.contactEmail.value.trim();
    await saveAdvertisementPricing(values);
  });
  document.getElementById('clear-advertisement-pricing').addEventListener('click', async () => {
    await saveAdvertisementPricing({ rate7Days: null, rate14Days: null, rate30Days: null, contactEmail: '' });
  });
  openExternalAdForm.addEventListener('click', () => {
    externalAdFormPanel.hidden = false;
    document.getElementById('external-ad-title').focus();
  });
  document.getElementById('cancel-external-ad-form').addEventListener('click', () => {
    externalAdForm.reset();
    document.getElementById('external-ad-button').value = 'Visit website';
    externalAdFormPanel.hidden = true;
  });
  externalAdForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    const button = form.querySelector('button[type="submit"]');
    const data = Object.fromEntries(new FormData(form).entries());
    button.disabled = true;
    externalAdStatus.textContent = 'Publishing advertisement…';
    try {
      const result = await api('api/admin/external-advertisements', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data)
      });
      form.reset();
      document.getElementById('external-ad-button').value = 'Visit website';
      externalAdFormPanel.hidden = true;
      externalAdStatus.textContent = result.message;
      await loadExternalAdvertisements();
    } catch (error) { externalAdStatus.textContent = error.message; }
    finally { button.disabled = false; }
  });
  adFilter.addEventListener('change', loadAdvertisementRequests);
  await loadAdvertisementPricing();
  await loadAdvertisementRequests();
  await loadExternalAdvertisements();
  await loadLiveAdvertisements();
});
