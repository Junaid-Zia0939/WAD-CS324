function getRoot() {
  return document.body.dataset.root || '';
}
function setTheme(theme) {
  const normalizedTheme = theme === 'dark' ? 'dark' : 'light';
  document.body.dataset.theme = normalizedTheme;
  try {
    localStorage.setItem('internshipSeekersTheme', normalizedTheme);
  } catch (error) {
    // The current page still changes theme if browser storage is unavailable.
  }
}
function createLink(text, href, className) {
  const link = document.createElement('a');
  link.textContent = text;
  link.href = href;
  if (className) {
    link.className = className;
  }
  return link;
}
async function buildNavbar() {
  const header = document.getElementById('site-header');
  if (!header) {
    return;
  }

  const root = getRoot();
  const currentPage = document.body.dataset.page;
  const isAuthPage = ['register', 'employer-register', 'login', 'admin-login', 'forgot-password', 'reset-password'].includes(currentPage);
  let account = null;
  try {
    const response = await fetch(root + 'api/auth/me', { credentials: 'same-origin' });
    if (response.ok) account = await response.json();
  } catch (error) {
    // The public site remains usable while the API is unavailable.
  }
  let savedTheme = 'light';
  try {
    savedTheme = localStorage.getItem('internshipSeekersTheme') === 'dark' ? 'dark' : 'light';
  } catch (error) {
    // Use the light theme when browser storage is unavailable.
  }
  setTheme(savedTheme);
  const navLinks = ['home', 'register', 'employer-register', 'login', 'admin-login'].includes(currentPage) ? [
    { page: 'home', text: 'Home', href: root + 'index.html' },
    ...(currentPage === 'home' ? [
      { page: 'internships', text: 'Find Internships', href: root + 'index.html#internships' },
      { page: 'how', text: 'How It Works', href: root + 'index.html#how-it-works' }
    ] : [])
  ] : [];
  if (!isAuthPage && currentPage !== 'home' && account && account.role === 'student') {
    navLinks.push({ page: 'student-dashboard', text: 'Dashboard', href: root + 'pages/html/student-dashboard.html' });
    navLinks.push({ page: 'profile-builder', text: 'Profile', href: root + 'pages/html/profile-builder.html' });
  }
  if (!isAuthPage && currentPage !== 'home' && account && account.role === 'employer') {
    navLinks.push({ page: 'employer-dashboard', text: 'Dashboard', href: root + 'pages/html/employer-dashboard.html' });
  }
  if (!isAuthPage && currentPage !== 'home' && account && account.role === 'admin') {
    navLinks.push({ page: 'admin-dashboard', text: 'Admin Tools', href: root + 'pages/html/admin-dashboard.html' });
  }
  if (!isAuthPage && currentPage !== 'home' && account) {
    const passwordPage = root + 'pages/html/change-password.html' + (account.role === 'admin' ? '?role=admin' : '');
    navLinks.push({ page: 'change-password', text: 'Change Password', href: passwordPage });
  }
  const brand = createLink('', root + 'index.html', 'brand');
  const logo = document.createElement('img');
  logo.className = 'brand-mark';
  logo.src = root + 'assets/images/logo.png';
  logo.alt = 'InternshipSeekers icon';
  brand.append(logo, 'InternshipSeekers');
  const menuButton = document.createElement('button');
  menuButton.className = 'menu-toggle';
  menuButton.type = 'button';
  menuButton.textContent = '\u2630';
  menuButton.setAttribute('aria-label', 'Open menu');
  menuButton.setAttribute('aria-expanded', 'false');
  const nav = document.createElement('nav');
  nav.className = 'nav';
  navLinks.forEach((item) => {
    const link = createLink(item.text, item.href);
    if (item.page === currentPage) {
      link.classList.add('active');
    }
    nav.append(link);
  });
  const actions = document.createElement('div');
  actions.className = 'header-actions';
  if (account && currentPage !== 'home' && !isAuthPage) {
    const logoutButton = document.createElement('button');
    logoutButton.className = 'button small logout-button';
    logoutButton.type = 'button';
    logoutButton.textContent = 'Log out';
    logoutButton.addEventListener('click', async function () {
      await fetch(root + 'api/auth/logout', { method: 'POST', credentials: 'same-origin' });
      window.location.href = root + 'pages/html/login.html';
    });
    actions.append(logoutButton);
  } else if (!account || currentPage === 'home') {
    actions.append(
      createLink('Login', root + 'pages/html/login.html', 'button small'),
      createLink('Sign Up', root + 'pages/html/register.html', 'button small')
    );
  }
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
    setTheme(nextTheme);
    updateThemeButton();
  });
  actions.append(themeButton);
  header.append(brand, menuButton, nav, actions);
  menuButton.addEventListener('click', function () {
    const isOpen = header.classList.toggle('open');
    menuButton.setAttribute('aria-expanded', String(isOpen));
    menuButton.textContent = isOpen ? '\u2715' : '\u2630';
  });
}
function buildFooter() {
  const footer = document.getElementById('site-footer');
  if (!footer) {
    return;
  }

  const root = getRoot();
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
function lazyLoadImages() {
  const lazyImages = document.querySelectorAll('img[data-src]');

  lazyImages.forEach((image) => {
    const box = image.getBoundingClientRect();
    const isNearScreen = box.top < window.innerHeight + 100 && box.bottom > 0;

    if (isNearScreen) {
      image.src = image.dataset.src;
      image.removeAttribute('data-src');
      image.classList.add('loaded');
      image.onerror = () => {
        if (image.dataset.fallbackApplied) {
          image.remove();
          return;
        }
        image.dataset.fallbackApplied = 'true';
        image.src = getRoot() + 'assets/images/placeholder.svg';
      };
    }
  });
}
function loadGuideAgent() {
  const root = getRoot();
  const stylesheet = document.createElement('link');
  stylesheet.rel = 'stylesheet';
  stylesheet.href = root + 'guide-agent.css';
  document.head.append(stylesheet);
  const script = document.createElement('script');
  script.src = root + 'guide-agent.js';
  script.defer = true;
  document.body.append(script);
}
document.addEventListener('DOMContentLoaded', function () {
  // Remove browser data written by the earlier prototype, including its
  // plaintext demo credentials. Current account and application data live in MongoDB.
  [
    'internshipSeekersStudentAccount', 'internshipSeekersEmployerAccount',
    'internshipSeekersProfile', 'internshipSeekersEmployerProfile',
    'internshipSeekersEmployerRoles', 'internshipSeekersApplications',
    'internshipSeekersSavedJobs'
  ].forEach((key) => localStorage.removeItem(key));
  sessionStorage.removeItem('internshipSeekersActiveAccount');
  buildNavbar();
  buildFooter();
  loadGuideAgent();
  lazyLoadImages();
  window.addEventListener('scroll', lazyLoadImages);
  window.addEventListener('resize', lazyLoadImages);
});
