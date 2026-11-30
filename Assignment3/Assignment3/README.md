# Assignment 3

InternshipSeekers is a static internship discovery prototype for students and employers. It continues the InternshipSeekers website by adding data driven internship listings, filtering and sorting, saved role summaries, shared responsive navigation, and lazy loaded showcase images using core JavaScript and DOM methods.

# Folder Structure

```text
Assignment3/
├── assets/
│   └── images/          # SVG artwork and image placeholders
├── bonuses/             # Individual optional bonus features
├── formValidation/      # Individual HTML, CSS, and JS files for both members
├── pages/
│   ├── html/             # Login, registration, profile, and dashboard pages
│   ├── css/              # Page specific styles
│   └── js/               # Page scripts and internship data
├── index.html            # Main landing page and internship browser
├── index.css             # Shared and landing page styles
├── index.js              # Shared navbar, footer, and image lazy loading
└── README.md
```

# Demo URLs

| Roll No. | Name | Role (Leader / Member) | Vercel URL | GitHub URL |
| --- | --- | --- | --- | --- |
| 010 | Junaid Zia | Not specified | Pending deployment | Pending repository URL |
| 057 | Manizha Qambary | Not specified |https://github.com/Manizha20/WAD-CS324/tree/main/Assignment3 | https://wad-cs324-ten.vercel.app/Assignment3/ |

# Contributions

| Member | Roll No. | Contribution |
| --- | --- | --- |
| Junaid Zia | 010 | Individual Part 3 form in `formValidation/010_Junaid_Zia.*` |
| Manizha Qambary | 057 | Individual Part 3 form in `formValidation/057_Manizha_Qambary.*` |
| Junaid Zia and Manizha Qambary | 010, 057 | Combined group work: Parts 1 and 2, including dynamic content, shared layout, lazy loading, filtering, sorting, event delegation, and summary calculations |

# Assignment Features

## Part 1: Dynamic Rendering, Shared Layout, and Lazy Loading

- `pages/js/data.js` stores the internship listings, steps, and gallery pictures as arrays of objects.
- `pages/js/home.js` creates the cards, steps, and gallery figures with DOM methods and array iteration.
- `index.js` builds the shared navigation bar and footer on the landing page, secondary pages, and both individual form pages. The hamburger button opens and closes the mobile menu.
- Images use `data-src`; the shared lazy loader checks the viewport on page load, scroll, and resize.

## Part 2: Array Functions and Event Handling

- Category buttons and the search field filter the listings with `.filter()`; the page shows a message when no listings match.
- The stipend and title options sort the filtered list with `.sort()` and comparator functions.
- Delegated click handlers inspect `dataset` values to show details and save or remove listings. `.find()` locates each selected listing, and `.reduce()` calculates the saved stipend total.

## Part 3: Individual Form Validation

- `formValidation/010_Junaid_Zia.html`, `.css`, and `.js` implement a domain-related interest form with name, email, phone, age, category, availability, and confirmation fields.
- The external script handles focus, blur, change, and submit events. It validates required choices, age bounds, and name, email, and phone patterns, then shows inline errors and alerts.
- `formValidation/057_Manizha_Qambary.html`, `.css`, and `.js` implement Manizha's individual application form, including Pakistani mobile-number and semester validation. Its layout and form fields adapt the supplied `305_Manizha` reference files; its project filenames follow Manizha's confirmed `057` roll prefix.

# Bonus Tasks

## Bonus 1: GitHub Open-Source Collaboration

Not completed yet. Add the group leader, contributors, and pull request links if this bonus is attempted.

## Bonus 2: Persistent Navbar

`index.js` stores the selected light or dark theme with `localStorage.setItem()` and restores it with `localStorage.getItem()` on every page. Use the theme button in the shared navigation bar to change the theme.

## Bonus 3: Individual Bonus Implementations

No bonus files have been added yet.
