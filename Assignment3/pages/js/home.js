// home.js - the logic of the home page (index.html)
//
// PART 1 (Dynamic rendering): cards are built from the arrays in data.js
// PART 2 (Array functions):   filter, sort, event delegation, find and reduce
//
// The flow of this file (the "main loop"):
//     user clicks / types  ->  change a variable  ->  updateList()
//     updateList() = filter the array -> sort the result -> draw the cards

document.addEventListener('DOMContentLoaded', function () {
  // -------------------------------------------------------------
  // 1. FIND THE HTML ELEMENTS WE NEED
  // -------------------------------------------------------------
  const internshipList = document.getElementById('internship-list');   // parent of all cards
  const categoryButtons = document.getElementById('category-buttons'); // parent of filter buttons
  const searchInput = document.getElementById('search-input');
  const sortSelect = document.getElementById('sort-select');
  const resultCount = document.getElementById('result-count');
  const noResults = document.getElementById('no-results');
  const stepsList = document.getElementById('steps-list');
  const gallery = document.getElementById('gallery');

  const detailsPlaceholder = document.getElementById('details-placeholder');
  const detailsBox = document.getElementById('details-box');

  const savedList = document.getElementById('saved-list');
  const savedEmpty = document.getElementById('saved-empty');
  const savedCount = document.getElementById('saved-count');
  const savedTotal = document.getElementById('saved-total');
  const savedAverage = document.getElementById('saved-average');

  // -------------------------------------------------------------
  // 2. THE CURRENT STATE (what the user has chosen so far)
  // -------------------------------------------------------------
  let selectedCategory = 'All';  // which category button is active
  let searchText = '';           // what the user typed in the search box
  let sortType = 'default';      // which sort option is chosen
  let selectedId = '';           // the card whose details are open
  const savedRoles = [];         // the internships the user saved (array of objects)

  // PLACEHOLDER is shown first; the real image is in data-src (lazy loading).
  const PLACEHOLDER = 'assets/images/placeholder.svg';

  // Turns 45000 into "PKR 45,000"
  function formatMoney(amount) {
    return 'PKR ' + amount.toLocaleString('en-US');
  }

  // Small helper: create a <span> with text and a CSS class.
  function createSpan(text, className) {
    const span = document.createElement('span');
    span.textContent = text;
    span.className = className;
    return span;
  }

  // -------------------------------------------------------------
  // 3. PART 1 - BUILDING THE PAGE FROM ARRAYS
  // -------------------------------------------------------------

  // Builds ONE internship card (an <article>) from ONE object.
  function createCard(item) {
    const card = document.createElement('article');
    card.className = 'featured-opportunity';
    if (item.id === selectedId) {
      card.classList.add('selected');
    }

    // Lazy image: src = small placeholder, data-src = the real image.
    const image = document.createElement('img');
    image.src = PLACEHOLDER;
    image.dataset.src = item.image;
    image.alt = item.title + ' internship';
    image.className = 'lazy';

    const content = document.createElement('div');

    const title = document.createElement('h3');
    title.textContent = item.title;

    const info = document.createElement('p');
    info.className = 'internship-info';
    info.append(
      createSpan(item.company, 'company-name'),
      createSpan(item.city, 'city-name'),
      createSpan(item.workType, 'work-type'),
      createSpan(item.category, 'duration')
    );

    const pay = document.createElement('p');
    pay.className = 'stipend';
    pay.textContent = formatMoney(item.stipend) + ' / month';

    const deadline = document.createElement('p');
    deadline.className = 'apply-date';
    deadline.textContent = 'Apply by ' + item.deadline;

    // Two buttons. data-action tells us WHAT was clicked,
    // data-id tells us WHICH internship. (Used by event delegation below.)
    const actions = document.createElement('div');
    actions.className = 'internship-actions';

    const detailsButton = document.createElement('button');
    detailsButton.className = 'button small';
    detailsButton.type = 'button';
    detailsButton.textContent = 'View details';
    detailsButton.dataset.action = 'details';
    detailsButton.dataset.id = item.id;

    const saveButton = document.createElement('button');
    saveButton.className = 'button small save-button';
    saveButton.type = 'button';
    saveButton.dataset.action = 'save';
    saveButton.dataset.id = item.id;
    // Is this internship already saved? .find() returns the object or undefined.
    const alreadySaved = savedRoles.find((role) => role.id === item.id);
    saveButton.textContent = alreadySaved ? 'Saved \u2713' : 'Save role';
    if (alreadySaved) {
      saveButton.classList.add('saved');
    }

    actions.append(detailsButton, saveButton);
    content.append(title, info, pay, deadline, actions);
    card.append(image, content);
    return card;
  }

  // Draws a whole list of cards. It always clears the old cards first.
  function renderInternships(list) {
    internshipList.replaceChildren(); // remove old cards

    list.forEach((item) => {
      internshipList.append(createCard(item));
    });

    lazyLoadImages(); // from index.js - load the images that are visible now
  }

  // "How it works" steps, built from the steps array.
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

  // Gallery pictures, built from the galleryImages array (lazy loaded).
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

  // -------------------------------------------------------------
  // 4. PART 2 - FILTER, SORT AND UPDATE
  // -------------------------------------------------------------

  // FILTER: keep only the internships that match the category AND the search text.
  // .filter() gives back a NEW array - the original internships array is not changed.
  function filterInternships() {
    return internships.filter((item) => {
      const categoryMatches = selectedCategory === 'All' || item.category === selectedCategory;

      // Search in the title, company and city (everything in lowercase).
      const text = (item.title + ' ' + item.company + ' ' + item.city).toLowerCase();
      const searchMatches = text.includes(searchText);

      return categoryMatches && searchMatches;
    });
  }

  // SORT: put the list in order. .sort() needs a "comparator" function:
  //   negative result -> a comes first, positive -> b comes first.
  // (.sort changes the array it is called on. We call it on the filtered copy,
  //  so the original internships array stays safe.)
  function sortInternships(list) {
    if (sortType === 'stipend-low') {
      list.sort((a, b) => a.stipend - b.stipend);        // small -> big
    } else if (sortType === 'stipend-high') {
      list.sort((a, b) => b.stipend - a.stipend);        // big -> small
    } else if (sortType === 'title-az') {
      list.sort((a, b) => a.title.localeCompare(b.title)); // A -> Z
    }
    // 'default' = keep the original order
    return list;
  }

  // The main function: filter -> sort -> draw. Every control calls this.
  function updateList() {
    const filtered = filterInternships();
    const sorted = sortInternships(filtered);

    renderInternships(sorted);

    resultCount.textContent = 'Showing ' + sorted.length + ' of ' + internships.length + ' internships';

    // Fallback message when nothing matches.
    noResults.hidden = sorted.length > 0;
  }

  // -------------------------------------------------------------
  // 5. DETAILS PANEL and SAVED LIST (uses .find and .reduce)
  // -------------------------------------------------------------

  // Shows the full information of one internship in the side panel.
  function showDetails(item) {
    selectedId = item.id;
    detailsPlaceholder.hidden = true;
    detailsBox.hidden = false;

    document.getElementById('details-title').textContent = item.title;
    document.getElementById('details-company').textContent = item.company + ' \u00B7 ' + item.city + ' \u00B7 ' + item.workType;
    document.getElementById('details-stipend').textContent = formatMoney(item.stipend) + ' per month';
    document.getElementById('details-deadline').textContent = 'Apply by ' + item.deadline;
    document.getElementById('details-description').textContent = item.description;
    document.getElementById('details-skills').textContent = 'Skills: ' + item.skills.join(', ');
  }

  // Redraws the saved list and calculates the live summary.
  function updateSavedBox() {
    savedList.replaceChildren();

    savedRoles.forEach((role) => {
      const li = document.createElement('li');
      li.textContent = role.title + ' (' + formatMoney(role.stipend) + ') ';

      const removeButton = document.createElement('button');
      removeButton.className = 'remove-saved';
      removeButton.type = 'button';
      removeButton.textContent = 'Remove';
      removeButton.dataset.action = 'remove';
      removeButton.dataset.id = role.id;

      li.append(removeButton);
      savedList.append(li);
    });

    savedEmpty.hidden = savedRoles.length > 0;

    // REDUCE: go through the array and add all the stipends into ONE number.
    // "sum" is the running total, "role" is the current item, 0 is the start value.
    const totalStipend = savedRoles.reduce((sum, role) => sum + role.stipend, 0);

    // Average = total divided by how many we saved (avoid dividing by zero).
    const average = savedRoles.length > 0 ? Math.round(totalStipend / savedRoles.length) : 0;

    savedCount.textContent = savedRoles.length;
    savedTotal.textContent = formatMoney(totalStipend);
    savedAverage.textContent = formatMoney(average);
  }

  // Save or un-save one internship.
  function toggleSave(item) {
    const alreadySaved = savedRoles.find((role) => role.id === item.id);

    if (alreadySaved) {
      const position = savedRoles.indexOf(alreadySaved);
      savedRoles.splice(position, 1); // remove it from the array
    } else {
      savedRoles.push(item);          // add it to the array
    }

    updateSavedBox();
  }

  // -------------------------------------------------------------
  // 6. EVENTS
  // -------------------------------------------------------------

  // --- Category buttons: ONE listener on the parent (event delegation) ---
  categoryButtons.addEventListener('click', function (e) {
    const category = e.target.dataset.category; // undefined if we did not click a button
    if (!category) {
      return;
    }

    selectedCategory = category;

    // Move the "active" look to the clicked button.
    categoryButtons.querySelectorAll('button').forEach((button) => {
      button.classList.remove('active');
    });
    e.target.classList.add('active');

    updateList();
  });

  // --- Search box: runs every time the user types a letter ---
  searchInput.addEventListener('input', function () {
    searchText = searchInput.value.trim().toLowerCase();
    updateList();
  });

  // --- Sort dropdown ---
  sortSelect.addEventListener('change', function () {
    sortType = sortSelect.value;
    updateList();
  });

  // --- EVENT DELEGATION on the card container ---
  // We do NOT add a listener to every button. We add ONE listener to the
  // parent (#internship-list). When any button inside is clicked, the click
  // "bubbles up" to the parent and e.target tells us which button it was.
  internshipList.addEventListener('click', function (e) {
    const action = e.target.dataset.action; // "details" or "save" (from data-action)
    if (!action) {
      return; // the click was not on one of our buttons
    }

    // data-id tells us which internship. .find() gets the full object from the array.
    const item = internships.find((internship) => internship.id === e.target.dataset.id);

    if (action === 'details') {
      showDetails(item);

      // Highlight only the clicked card.
      internshipList.querySelectorAll('.featured-opportunity').forEach((card) => {
        card.classList.remove('selected');
      });
      e.target.closest('.featured-opportunity').classList.add('selected');

      detailsBox.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }

    if (action === 'save') {
      toggleSave(item);

      // Change only the clicked button (no need to redraw all cards).
      const isSaved = savedRoles.find((role) => role.id === item.id);
      e.target.textContent = isSaved ? 'Saved \u2713' : 'Save role';
      e.target.classList.toggle('saved', Boolean(isSaved));
    }
  });

  // --- EVENT DELEGATION again, on the saved list (for the Remove buttons) ---
  savedList.addEventListener('click', function (e) {
    if (e.target.dataset.action !== 'remove') {
      return;
    }

    const item = internships.find((internship) => internship.id === e.target.dataset.id);
    toggleSave(item); // it is already saved, so this removes it
    updateList();     // redraw cards so the button says "Save role" again
  });

  // -------------------------------------------------------------
  // 7. START: draw everything for the first time
  // -------------------------------------------------------------
  renderSteps();
  renderGallery();
  updateList();
  updateSavedBox();
});
