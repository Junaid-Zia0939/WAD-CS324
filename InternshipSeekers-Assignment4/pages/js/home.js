
document.addEventListener('DOMContentLoaded', async function () {
  const internshipList = document.getElementById('internship-list');
  const categoryButtons = document.getElementById('category-buttons');
  const searchInput = document.getElementById('search-input');
  const sortSelect = document.getElementById('sort-select');
  const resultCount = document.getElementById('result-count');
  const noResults = document.getElementById('no-results');
  const stepsList = document.getElementById('steps-list');
  const gallery = document.getElementById('gallery');
  const featuredAdGrid = document.getElementById('featured-ad-grid');
  const featuredAdPrev = document.getElementById('featured-ad-prev');
  const featuredAdNext = document.getElementById('featured-ad-next');
  const advertisementPricing = document.getElementById('advertisement-pricing');

  const detailsPlaceholder = document.getElementById('details-placeholder');
  const detailsBox = document.getElementById('details-box');

  let internships = [];
  let selectedCategory = 'All';
  let searchText = '';
  let sortType = 'default';
  let selectedId = '';
  let selectedInternship = null;
  let currentUser = null;
  const appliedInternshipIds = new Set();
  let featuredAdvertisements = [];
  let featuredAdIndex = 0;
  const PLACEHOLDER = 'assets/images/placeholder.svg';
  const apiRequest = async (url, options = {}) => {
    const response = await fetch(url, { credentials: 'same-origin', ...options });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || 'Request failed.');
    return result;
  };
  function formatMoney(amount) {
    return amount == null ? 'Stipend not specified' : 'PKR ' + Number(amount).toLocaleString('en-US');
  }
  function formatDateOnly(value) {
    if (!value) return 'Not specified';
    const date = new Date(`${String(value).slice(0, 10)}T00:00:00`);
    return Number.isNaN(date.getTime()) ? 'Not specified' : date.toLocaleDateString();
  }
  function formatInternshipDate(dateValue, monthValue) {
    if (dateValue) return formatDateOnly(dateValue);
    if (!monthValue) return 'Not specified';
    const date = new Date(`${monthValue}-01T00:00:00`);
    return Number.isNaN(date.getTime()) ? 'Not specified' : date.toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
  }
  function createSpan(text, className) {
    const span = document.createElement('span');
    span.textContent = text;
    span.className = className;
    return span;
  }
  function createCard(item) {
    const card = document.createElement('article');
    card.className = 'featured-opportunity';
    if (item._id === selectedId) {
      card.classList.add('selected');
    }
    const image = document.createElement('img');
    image.src = PLACEHOLDER;
    if (item.imageUrl) image.dataset.src = item.imageUrl;
    image.alt = item.title + ' internship';
    image.className = 'lazy';

    const content = document.createElement('div');

    const title = document.createElement('h3');
    title.textContent = item.title;

    const info = document.createElement('p');
    info.className = 'internship-info';
    info.append(
      createSpan(item.companyName, 'company-name'),
      createSpan(item.location, 'city-name'),
      createSpan(item.workMode, 'work-type'),
      createSpan(item.category, 'duration')
    );

    const pay = document.createElement('p');
    pay.className = 'stipend';
    pay.textContent = item.compensationText || (item.stipend == null ? 'Stipend not specified' : formatMoney(item.stipend) + ' / month');

    content.append(title, info, pay);

    const deadline = document.createElement('p');
    deadline.className = 'apply-date';
    deadline.textContent = item.deadline ? 'Apply by ' + formatDateOnly(item.deadline) : 'Deadline not specified';
    const actions = document.createElement('div');
    actions.className = 'internship-actions';

    const detailsButton = document.createElement('button');
    detailsButton.className = 'button small';
    detailsButton.type = 'button';
    detailsButton.textContent = 'View details';
    detailsButton.dataset.action = 'details';
    detailsButton.dataset.id = item._id;

    actions.append(detailsButton);
    content.append(deadline, actions);
    card.append(image, content);
    return card;
  }
  function renderFeaturedAdvertisements(items) {
    if (!featuredAdGrid) return;
    featuredAdvertisements = items;
    featuredAdIndex = 0;
    renderCurrentFeaturedAdvertisement();
  }
  function renderAdvertisementPricing(pricing) {
    if (!advertisementPricing) return;
    advertisementPricing.replaceChildren();
    const plans = pricing.plans || [];
    if (plans.length) {
      plans.forEach((plan) => {
        const item = document.createElement('div');
        item.className = 'ad-pricing-option';
        const duration = document.createElement('strong');
        duration.textContent = `${plan.durationDays} days`;
        const price = document.createElement('span');
        price.textContent = `${plan.currency} ${Number(plan.price).toLocaleString()}`;
        item.append(duration, price);
        advertisementPricing.append(item);
      });
    } else {
      const empty = document.createElement('p');
      empty.className = 'muted';
      empty.textContent = 'Featured internship ad packages are being updated.';
      advertisementPricing.append(empty);
    }
    if (pricing.contactEmail) {
  const contact = document.createElement('a');
  contact.href =
    `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(pricing.contactEmail)}&su=${encodeURIComponent('Custom advertisement duration')}`;
  contact.target = '_blank';
  contact.rel = 'noopener noreferrer';
  contact.textContent =
    `Contact ${pricing.contactEmail} for a longer or custom duration`;
  advertisementPricing.append(contact);
}
  }
  function renderCurrentFeaturedAdvertisement() {
    if (!featuredAdGrid) return;
    featuredAdGrid.replaceChildren();
    if (!featuredAdvertisements.length) {
      const empty = document.createElement('p');
      empty.className = 'empty-state';
      empty.textContent = 'No featured advertisements right now.';
      featuredAdGrid.append(empty);
      updateFeaturedAdControls();
      return;
    }
    const item = featuredAdvertisements[featuredAdIndex];
    const card = document.createElement('article');
    card.className = 'featured-ad-card card';
    card.setAttribute('role', 'group');
    card.setAttribute('aria-label', `Advertisement ${featuredAdIndex + 1} of ${featuredAdvertisements.length}`);
    if (item.imageUrl) {
      const image = document.createElement('img');
      image.src = item.imageUrl;
      image.alt = `${item.title} at ${item.companyName}`;
      image.loading = 'lazy';
      image.onerror = () => image.remove();
      card.append(image);
    }
    const sponsored = document.createElement('span');
    sponsored.className = 'sponsored-label';
    sponsored.textContent = `${item.isExternal ? 'External partner' : 'Sponsored internship'} · ${featuredAdIndex + 1} of ${featuredAdvertisements.length}`;
    const title = document.createElement('h3');
    title.textContent = item.title;
    const company = document.createElement('p');
    company.className = 'muted';
    company.textContent = [item.companyName, item.location, item.workMode].filter(Boolean).join(' · ');
    const description = document.createElement('p');
    const pay = document.createElement('p');
    pay.className = 'stipend';
    pay.textContent = item.compensationText || (item.stipend == null ? 'Stipend not specified' : formatMoney(item.stipend) + ' / month');
    const actions = document.createElement('div');
    actions.className = 'internship-actions';
    let destinationUrl = '';
    try {
      const url = new URL(item.sourceUrl || '');
      if (['http:', 'https:'].includes(url.protocol)) destinationUrl = url.href;
    } catch (error) { destinationUrl = ''; }
    card.append(sponsored, title, company);
    if (item.isExternal && item.description) {
      description.textContent = item.description;
      card.append(description);
    } else if (!item.isExternal) {
      card.append(pay);
      const detailsButton = document.createElement('button');
      detailsButton.className = 'button small';
      detailsButton.type = 'button';
      detailsButton.textContent = 'View details';
      detailsButton.addEventListener('click', () => {
        const fullListing = internships.find((job) => String(job._id) === String(item._id)) || item;
        showDetails(fullListing);
        document.getElementById('details-panel').scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
      actions.append(detailsButton);
    }
    if (destinationUrl) {
      const link = document.createElement('a');
      link.className = 'button small secondary';
      link.textContent = item.buttonLabel || (item.isExternal ? 'Visit website' : 'Visit internship website');
      link.href = destinationUrl;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      actions.append(link);
    }
    if (actions.childElementCount) card.append(actions);
    featuredAdGrid.append(card);
    updateFeaturedAdControls();
  }
  function updateFeaturedAdControls() {
    if (!featuredAdGrid || !featuredAdPrev || !featuredAdNext) return;
    const hasMultiple = featuredAdvertisements.length > 1;
    featuredAdPrev.hidden = !hasMultiple;
    featuredAdNext.hidden = !hasMultiple;
    featuredAdPrev.disabled = !hasMultiple;
    featuredAdNext.disabled = !hasMultiple;
  }
  function changeFeaturedAdvertisement(step) {
    if (featuredAdvertisements.length < 2) return;
    featuredAdIndex = (featuredAdIndex + step + featuredAdvertisements.length) % featuredAdvertisements.length;
    renderCurrentFeaturedAdvertisement();
  }
  function renderInternships(list) {
    internshipList.replaceChildren();

    list.forEach((item) => {
      internshipList.append(createCard(item));
    });

    lazyLoadImages();
  }
  function renderSteps() {
    steps.map((step) => {
      const article = document.createElement('article');
      article.className = 'step';

      const number = document.createElement('div');
      number.className = 'number';
      number.textContent = step.number;

      const title = document.createElement('h3');
      title.textContent = step.title;

      const text = document.createElement('p');
      text.textContent = step.text;

      article.append(number, title, text);
      return article;
    }).forEach((article) => {
      stepsList.append(article);
    });
  }
  function renderGallery() {
    galleryImages.forEach((item) => {
      const figure = document.createElement('figure');
      figure.className = 'gallery-item';

      const image = document.createElement('img');
      image.src = PLACEHOLDER;
      image.dataset.src = item.src;
      image.alt = item.alt;
      image.className = 'lazy';

      const caption = document.createElement('figcaption');
      caption.textContent = item.caption;

      figure.append(image, caption);
      gallery.append(figure);
    });

    lazyLoadImages();
  }
  function filterInternships() {
    return internships.filter((item) => {
      const imageAvailable = typeof item.imageUrl === 'string' && item.imageUrl.trim().length > 0;
      if (!searchText && !imageAvailable) return false;
      const categoryMatches = selectedCategory === 'All' || item.category === selectedCategory;
      const text = [item.title, item.companyName, item.location, item.description, item.workMode,
        ...(item.requiredSkills || []), item.compensationText].filter(Boolean).join(' ').toLowerCase();
      const searchMatches = text.includes(searchText);

      return categoryMatches && searchMatches;
    });
  }
  function sortInternships(list) {
    if (sortType === 'stipend-low') {
      list.sort((a, b) => a.stipend - b.stipend);
    } else if (sortType === 'stipend-high') {
      list.sort((a, b) => b.stipend - a.stipend);
    } else if (sortType === 'title-az') {
      list.sort((a, b) => a.title.localeCompare(b.title));
    }
    return list;
  }
  function updateList() {
    const filtered = filterInternships();
    const sorted = sortInternships(filtered);

    renderInternships(sorted);

    resultCount.textContent = searchText
      ? `Showing ${sorted.length} matching internships from all ${internships.length} active listings`
      : `Showing ${sorted.length} internships with images from ${internships.length} active listings`;
    noResults.hidden = sorted.length > 0;
  }
  function showDetails(item) {
    selectedId = item._id;
    selectedInternship = item;
    detailsPlaceholder.hidden = true;
    detailsBox.hidden = false;

    document.getElementById('details-title').textContent = item.title;
    document.getElementById('details-company').textContent = [item.companyName, item.location, item.workMode, item.category].filter(Boolean).join(' · ');
    document.getElementById('details-duration').textContent = item.duration || 'Not specified in listing';
    document.getElementById('details-stipend').textContent = item.compensationText
      || (item.stipend != null ? `${formatMoney(item.stipend)} per month` : 'Not specified in listing');
    document.getElementById('details-deadline').textContent = formatDateOnly(item.deadline);
    document.getElementById('details-start-date').textContent = formatInternshipDate(item.startDate, item.startMonth);
    document.getElementById('details-end-date').textContent = formatInternshipDate(item.endDate, item.endMonth);
    const detailsImage = document.getElementById('details-image');
    detailsImage.hidden = !item.imageUrl;
    detailsImage.alt = item.imageUrl ? `${item.title} internship` : '';
    detailsImage.onerror = () => { detailsImage.hidden = true; };
    if (item.imageUrl) detailsImage.src = item.imageUrl;
    const sourcePay = document.getElementById('details-compensation-source');
    if (sourcePay) {
      sourcePay.textContent = item.compensationText && item.stipend != null
        ? `Normalized for matching: ${formatMoney(item.stipend)} per month` : '';
      sourcePay.hidden = !sourcePay.textContent;
    }
    document.getElementById('details-description').textContent = item.description;
    document.getElementById('details-skills').textContent = 'Skills: ' + (item.requiredSkills || []).join(', ');
    const websiteLink = document.getElementById('details-website-link');
    try {
      const sourceUrl = new URL(item.sourceUrl || '');
      websiteLink.href = sourceUrl.href;
      websiteLink.hidden = !['http:', 'https:'].includes(sourceUrl.protocol);
      websiteLink.textContent = 'Visit internship website';
    } catch (error) {
      websiteLink.removeAttribute('href');
      websiteLink.hidden = true;
    }
    const registeredEmployerListing = item.hasRegisteredEmployer === true;
    const applyButton = document.getElementById('details-apply-profile');
    applyButton.hidden = !registeredEmployerListing || Boolean(currentUser && currentUser.role !== 'student');
    applyButton.disabled = currentUser?.role === 'student' && appliedInternshipIds.has(String(item._id));
    applyButton.textContent = !currentUser ? 'Sign in to apply with profile'
      : applyButton.disabled ? 'Applied with profile' : 'Apply with profile';
    document.getElementById('details-application').textContent = registeredEmployerListing
      ? 'Apply with your InternshipSeekers profile or visit the employer’s website.'
      : websiteLink.hidden
        ? 'This listing does not have a registered InternshipSeekers employer or a usable application website link.'
        : 'This employer is not registered on InternshipSeekers. Apply by visiting the internship website.';
    document.getElementById('details-apply-message').textContent = '';
  }
  categoryButtons.addEventListener('click', function (e) {
    const category = e.target.dataset.category;
    if (!category) {
      return;
    }

    selectedCategory = category;
    categoryButtons.querySelectorAll('button').forEach((button) => {
      button.classList.remove('active');
    });
    e.target.classList.add('active');

    updateList();
  });
  searchInput.addEventListener('input', function () {
    searchText = searchInput.value.trim().toLowerCase();
    updateList();
  });
  featuredAdPrev?.addEventListener('click', () => changeFeaturedAdvertisement(-1));
  featuredAdNext?.addEventListener('click', () => changeFeaturedAdvertisement(1));
  document.getElementById('details-apply-profile')?.addEventListener('click', async (event) => {
    const button = event.currentTarget;
    const status = document.getElementById('details-apply-message');
    if (!selectedInternship) return;
    if (!currentUser) {
      window.location.href = 'pages/html/login.html';
      return;
    }
    if (currentUser.role !== 'student' || selectedInternship.hasRegisteredEmployer !== true) return;
    button.disabled = true;
    status.textContent = 'Submitting your profile application…';
    try {
      await apiRequest('/api/student/applications', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ internshipId: selectedInternship._id })
      });
      appliedInternshipIds.add(String(selectedInternship._id));
      button.textContent = 'Applied with profile';
      status.textContent = 'Your application was sent to the employer.';
    } catch (error) {
      status.textContent = error.message;
      button.disabled = false;
    }
  });
  window.setInterval(() => {
    if (!document.hidden) changeFeaturedAdvertisement(1);
  }, 4000);
  sortSelect.addEventListener('change', function () {
    sortType = sortSelect.value;
    updateList();
  });
  internshipList.addEventListener('click', function (e) {
    const action = e.target.dataset.action;
    if (!action) {
      return;
    }
    const item = internships.find((internship) => internship._id === e.target.dataset.id);
    if (!item) return;

    if (action === 'details') {
      showDetails(item);
      internshipList.querySelectorAll('.featured-opportunity').forEach((card) => {
        card.classList.remove('selected');
      });
      e.target.closest('.featured-opportunity').classList.add('selected');

      detailsBox.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }

  });
  try {
    currentUser = await apiRequest('/api/auth/me');
    if (currentUser.role === 'student') {
      const { applications } = await apiRequest('/api/student/applications');
      applications.forEach((application) => {
        if (application.internshipId?._id) appliedInternshipIds.add(String(application.internshipId._id));
      });
    }
  } catch (error) { currentUser = null; }
  try {
    const result = await apiRequest('/api/internships');
    internships = result.internships;
  } catch (error) {
    noResults.hidden = false;
    noResults.textContent = 'Internships could not be loaded. Please refresh or try again later.';
  }
  try {
    const featuredResult = await apiRequest('/api/internships?featured=true');
    renderFeaturedAdvertisements(featuredResult.internships);
  } catch (error) {
    renderFeaturedAdvertisements([]);
  }
  try {
    renderAdvertisementPricing(await apiRequest('/api/internships/advertisement-pricing'));
  } catch (error) {
    renderAdvertisementPricing({ plans: [], contactEmail: '' });
  }
  renderSteps();
  renderGallery();
  updateList();
});
