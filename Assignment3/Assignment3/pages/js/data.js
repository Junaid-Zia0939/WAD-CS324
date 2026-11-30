// data.js - all the data of the home page, stored as arrays of objects.
// home.js reads these arrays and builds the HTML from them.
// To add a new internship you only add one more object here - no HTML to copy.

// Every internship has the same fields:
//   id        - unique text, used to find the internship later (.find)
//   title, company, city, workType
//   category  - used by the category filter buttons
//   stipend   - a NUMBER (monthly pay in PKR), used for sorting and for the total
//   deadline, image, skills, description
const internships = [
  {
    id: 'web-intern', title: 'Frontend Development Intern', company: 'NETSOL Technologies',
    city: 'Lahore', workType: 'Hybrid', category: 'Technology', stipend: 45000,
    deadline: 'December 15, 2026', image: 'assets/images/technology.svg',
    skills: ['HTML', 'CSS', 'JavaScript'],
    description: 'Build and test pages for a customer-facing website with a frontend mentor.'
  },
  {
    id: 'data-intern', title: 'Data Analyst Intern', company: 'Teyzix Core',
    city: 'Remote', workType: 'Remote', category: 'Data', stipend: 40000,
    deadline: 'December 20, 2026', image: 'assets/images/data.svg',
    skills: ['Python', 'SQL', 'Excel'],
    description: 'Clean datasets, make simple charts and summarize patterns for the project team.'
  },
  {
    id: 'design-intern', title: 'Product Design Intern', company: '10Pearls',
    city: 'Karachi', workType: 'Hybrid', category: 'Design', stipend: 35000,
    deadline: 'December 25, 2026', image: 'assets/images/design.svg',
    skills: ['Figma', 'Prototyping'],
    description: 'Turn wireframes into clear prototypes and help prepare designs for usability reviews.'
  },
  {
    id: 'backend-intern', title: 'Node.js Backend Intern', company: 'CodeCraft Labs',
    city: 'Lahore', workType: 'On-site', category: 'Technology', stipend: 50000,
    deadline: 'January 5, 2027', image: 'assets/images/technology.svg',
    skills: ['JavaScript', 'Node.js', 'Databases'],
    description: 'Help build small APIs and learn how a real backend team works.'
  },
  {
    id: 'mobile-intern', title: 'Flutter App Development Intern', company: 'AppForge Studio',
    city: 'Islamabad', workType: 'Hybrid', category: 'Technology', stipend: 48000,
    deadline: 'January 10, 2027', image: 'assets/images/technology.svg',
    skills: ['Dart', 'Flutter'],
    description: 'Create screens for a mobile app and fix small bugs with a senior developer.'
  },
  {
    id: 'python-intern', title: 'Python Automation Intern', company: 'Teyzix Core',
    city: 'Remote', workType: 'Remote', category: 'Technology', stipend: 38000,
    deadline: 'December 30, 2026', image: 'assets/images/technology.svg',
    skills: ['Python', 'Scripting'],
    description: 'Write small scripts that help the operations team organize research data.'
  },
  {
    id: 'sql-intern', title: 'SQL Reporting Intern', company: 'Insight Analytics',
    city: 'Islamabad', workType: 'On-site', category: 'Data', stipend: 36000,
    deadline: 'January 8, 2027', image: 'assets/images/data.svg',
    skills: ['SQL', 'Reports'],
    description: 'Write and improve queries that support weekly business reports.'
  },
  {
    id: 'ml-intern', title: 'Machine Learning Intern', company: 'NETSOL Technologies',
    city: 'Lahore', workType: 'Hybrid', category: 'Data', stipend: 55000,
    deadline: 'January 15, 2027', image: 'assets/images/data.svg',
    skills: ['Python', 'Statistics', 'Pandas'],
    description: 'Explore data and train simple models as part of a small research team.'
  },
  {
    id: 'ux-intern', title: 'UI/UX Research Intern', company: '10Pearls',
    city: 'Karachi', workType: 'Remote', category: 'Design', stipend: 33000,
    deadline: 'January 12, 2027', image: 'assets/images/design.svg',
    skills: ['User research', 'Wireframes'],
    description: 'Interview users, collect feedback and help the team improve app screens.'
  },
  {
    id: 'graphic-intern', title: 'Graphic Design Intern', company: 'Pixel Studio',
    city: 'Islamabad', workType: 'On-site', category: 'Design', stipend: 28000,
    deadline: 'December 28, 2026', image: 'assets/images/design.svg',
    skills: ['Photoshop', 'Illustrator'],
    description: 'Design posters, social media images and simple brand material.'
  },
  {
    id: 'marketing-intern', title: 'Digital Marketing Intern', company: 'BrightMedia',
    city: 'Lahore', workType: 'Hybrid', category: 'Business', stipend: 30000,
    deadline: 'January 3, 2027', image: 'assets/images/business.svg',
    skills: ['Social media', 'Writing'],
    description: 'Plan posts, track campaign results and help grow the company pages.'
  },
  {
    id: 'ops-intern', title: 'Business Operations Intern', company: 'Market Bridge',
    city: 'Karachi', workType: 'On-site', category: 'Business', stipend: 32000,
    deadline: 'January 20, 2027', image: 'assets/images/business.svg',
    skills: ['Excel', 'Communication'],
    description: 'Support research and daily operations and help improve customer service.'
  }
];

// The three "How it works" steps.
const steps = [
  { number: '1', title: 'Build Your Profile', text: 'Add your education and skills, then rate your proficiency on a 1\u20133 scale.' },
  { number: '2', title: 'Compare Your Skills', text: 'Review how your abilities line up with internship requirements.' },
  { number: '3', title: 'Apply with Confidence', text: 'Review role details and follow the employer\u2019s application instructions.' }
];

// Pictures for the gallery section (these are lazy loaded).
const galleryImages = [
  { src: 'assets/images/gallery-1.svg', caption: 'Interns working together', alt: 'Interns working together on a project' },
  { src: 'assets/images/gallery-2.svg', caption: 'Mentors guiding new talent', alt: 'A mentor helping a student' },
  { src: 'assets/images/gallery-3.svg', caption: 'Design workshop day', alt: 'Students in a design workshop' },
  { src: 'assets/images/gallery-4.svg', caption: 'Career talks and events', alt: 'A career talk with students' },
  { src: 'assets/images/gallery-5.svg', caption: 'Real projects for students', alt: 'Students presenting a project' },
  { src: 'assets/images/gallery-6.svg', caption: 'Meeting employers', alt: 'Students meeting employers' }
];
