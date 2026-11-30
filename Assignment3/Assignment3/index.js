// index.js - shared code used by EVERY page (index.html and all pages in pages/html/)
//
// What is in this file:
//   1. getRoot() and getActiveAccount()  - two small helper functions
//   2. buildNavbar()                     - builds the navbar once, for all pages
//   3. buildFooter()                     - builds the footer once, for all pages
//   4. lazyLoadImages()                  - loads images only when they come into view
//   5. DOMContentLoaded                  - runs everything when the page is ready

// ---------------------------------------------------------------
// 1. HELPERS
// ---------------------------------------------------------------

// Every page has <body data-root="..."> :
//   index.html            -> data-root=""        (it is in the main folder)
//   pages/html/login.html -> data-root="../../"  (it is two folders deeper)
// We put this "root" in front of every link, so links work from every folder.
function getRoot() {
  return document.body.dataset.root || '';
}

// The login pages save the logged-in user in sessionStorage.
// This returns that user (an object) or null if nobody is logged in.
function getActiveAccount() {
  return JSON.parse(sessionStorage.getItem('internshipSeekersActiveAccount') || 'null');
}

// The theme preference is shared by every page through localStorage.
function getThemePreference() {
  return localStorage.getItem('internshipSeekersTheme') || 'light';
}

function setTheme(theme) {
  document.body.dataset.theme = theme;
}

// Small helper: create an <a> link with text and href.
function createLink(text, href, className) {
  const link = document.createElement('a');
  link.textContent = text;
  link.href = href;
  if (className) {
    link.className = className;
  }
  return link;
}

// ---------------------------------------------------------------
// 2. NAVBAR (built with JavaScript, so we never copy-paste it)
// ---------------------------------------------------------------
function buildNavbar() {
  const header = document.getElementById('site-header');
  if (!header) {
    return; // this page has no header placeholder
  }

  const root = getRoot();
  const currentPage = document.body.dataset.page; // e.g. "home", "login"
  const account = getActiveAccount();
  setTheme(getThemePreference());

  // The navigation links are stored as an array of objects.
  const navLinks = [
    { page: 'home', text: 'Home', href: root + 'index.html' },
    { page: 'internships', text: 'Find Internships', href: root + 'index.html#internships' },
    { page: 'how', text: 'How It Works', href: root + 'index.html#how-it-works' }
  ];

  // Extra links only for people who are logged in.
  if (account && account.role === 'student') {
    navLinks.push({ page: 'student-dashboard', text: 'Dashboard', href: root + 'pages/html/student-dashboard.html' });
    navLinks.push({ page: 'profile-builder', text: 'Profile', href: root + 'pages/html/profile-builder.html' });
  }
  if (account && account.role === 'employer') {
    navLinks.push({ page: 'employer-dashboard', text: 'Dashboard', href: root + 'pages/html/employer-dashboard.html' });
  }

  // --- Brand (logo + name) ---
  const brand = createLink('', root + 'index.html', 'brand');
  const logo = document.createElement('img');
  logo.className = 'brand-mark';
  logo.src = root + 'assets/images/logo.svg';
  logo.alt = 'InternshipSeekers icon';
  brand.append(logo, 'InternshipSeekers');

  // --- Hamburger button (only visible on small screens, see index.css) ---
  const menuButton = document.createElement('button');
  menuButton.className = 'menu-toggle';
  menuButton.type = 'button';
  menuButton.textContent = '\u2630'; // the three-lines icon
  menuButton.setAttribute('aria-label', 'Open menu');
  menuButton.setAttribute('aria-expanded', 'false');

  // --- Navigation links ---
  const nav = document.createElement('nav');
  nav.className = 'nav';
  navLinks.forEach((item) => {
    const link = createLink(item.text, item.href);
    if (item.page === currentPage) {
      link.classList.add('active'); // highlight the page we are on
    }
    nav.append(link);
  });

  // --- Right side buttons: Login/Sign Up, or Log out ---
  const actions = document.createElement('div');
  actions.className = 'header-actions';
  if (account) {
    const logoutButton = document.createElement('button');
    logoutButton.className = 'button small logout-button';
    logoutButton.type = 'button';
    logoutButton.textContent = 'Log out';
    logoutButton.addEventListener('click', function () {
      sessionStorage.removeItem('internshipSeekersActiveAccount');
      window.location.href = root + 'pages/html/login.html';
    });
    actions.append(logoutButton);
  } else {
    actions.append(
      createLink('Login', root + 'pages/html/login.html', 'button small'),
      createLink('Sign Up', root + 'pages/html/register.html', 'button small')
    );
  }

  // Optional Assignment 3 bonus: keep the chosen theme between pages/reloads.
  const themeButton = document.createElement('button');
  themeButton.className = 'button small theme-toggle';
  themeButton.type = 'button';

  function updateThemeButton() {
    const isDark = document.body.dataset.theme === 'dark';
    themeButton.textContent = isDark ? 'Light mode' : 'Dark mode';
    themeButton.setAttribute('aria-label', isDark ? 'Switch to light mode' : 'Switch to dark mode');
  }

  updateThemeButton();
  themeButton.addEventListener('click', function () {
    const nextTheme = document.body.dataset.theme === 'dark' ? 'light' : 'dark';
    localStorage.setItem('internshipSeekersTheme', nextTheme);
    setTheme(nextTheme);
    updateThemeButton();
  });
  actions.append(themeButton);

  // Put everything inside the header.
  header.append(brand, menuButton, nav, actions);

  // --- Hamburger menu: show / hide the menu when the button is clicked ---
  menuButton.addEventListener('click', function () {
    // classList.toggle adds the class "open" if it is missing, removes it if it is there.
    // index.css shows the menu only when the header has the class "open" (on small screens).
    const isOpen = header.classList.toggle('open');
    menuButton.setAttribute('aria-expanded', String(isOpen));
    menuButton.textContent = isOpen ? '\u2715' : '\u2630'; // X when open, lines when closed
  });
}

// ---------------------------------------------------------------
// 3. FOOTER (also built once)
// ---------------------------------------------------------------
function buildFooter() {
  const footer = document.getElementById('site-footer');
  if (!footer) {
    return;
  }

  const root = getRoot();

  // Each footer column: a heading and a list of links.
  const columns = [
    {
      title: 'About Us',
      links: [
        { text: 'How it works', href: root + 'index.html#how-it-works' },
        { text: 'Featured internships', href: root + 'index.html#internships' }
      ]
    },
    {
      title: 'Support',
      links: [
        { text: 'Contact support', href: 'https://mail.google.com/mail/?view=cm&fs=1&to=jzia.explorer@gmail.com' }
      ]
    },
    {
      title: 'For Students',
      links: [{ text: 'Create account', href: root + 'pages/html/register.html' }]
    },
    {
      title: 'For Employers',
      links: [{ text: 'Register as an employer', href: root + 'pages/html/employer-register.html' }]
    }
  ];

  columns.forEach((column) => {
    const box = document.createElement('div');
    const heading = document.createElement('strong');
    heading.textContent = column.title;
    box.append(heading);
    column.links.forEach((item) => {
      box.append(createLink(item.text, item.href));
    });
    footer.append(box);
  });

  const copyright = document.createElement('div');
  copyright.className = 'copyright';
  copyright.textContent = 'Internship Seekers by QAU Students \u00A9 2026 InternshipSeekers';
  footer.append(copyright);
}

// ---------------------------------------------------------------
// 4. LAZY LOADING
// ---------------------------------------------------------------
// Lazy images are written like this:
//     <img src="placeholder.svg" data-src="real-image.svg">
// The browser first shows the small placeholder. The real image (data-src)
// is copied into src only when the image comes near the screen.
function lazyLoadImages() {
  const lazyImages = document.querySelectorAll('img[data-src]');

  lazyImages.forEach((image) => {
    const box = image.getBoundingClientRect(); // position of the image on screen
    const isNearScreen = box.top < window.innerHeight + 100 && box.bottom > 0;

    if (isNearScreen) {
      image.src = image.dataset.src;      // load the real image
      image.removeAttribute('data-src');  // so we do not load it twice
      image.classList.add('loaded');      // used by CSS for a small fade-in
    }
  });
}

// ---------------------------------------------------------------
// 5. START EVERYTHING WHEN THE PAGE IS READY
// ---------------------------------------------------------------
document.addEventListener('DOMContentLoaded', function () {
  buildNavbar();
  buildFooter();
  lazyLoadImages(); // load the images that are already visible

  // Check again whenever the user scrolls or resizes the window.
  window.addEventListener('scroll', lazyLoadImages);
  window.addEventListener('resize', lazyLoadImages);
});
