# InternshipSeekers

InternshipSeekers is a Pakistani internship discovery platform. It retains the A1–A3 HTML, CSS, and vanilla JavaScript interface and now uses an Express/MongoDB backend for account and internship data.

## Current implementation status

- Existing landing, registration, login, student, employer, and form validation pages are retained.
- An Express server serves the existing site and provides database-backed student/employer authentication, student profiles, internship listings/posting, saved roles, applications, and matches.
- Mongoose connection caching and MongoDB models are in place for students, companies, target URLs, internships, matches, applications, and saved internships.
- Vercel configuration routes requests through the Express serverless function.
- A Vercel Cron schedule is configured for **2:00 AM Pakistan Standard Time (21:00 UTC)** daily.
- Student, employer, and admin login; student profiles; internships; applications; saved roles; target URLs; and match records use MongoDB. SerpApi job discovery, direct company-site scraping, delta matching, full nightly reconciliation, the protected nightly pipeline endpoint, and admin account tools are implemented.
- The Gemini site guide is available through `POST /api/ai/guide`. It receives the current page title, route, visible headings/actions, and role, and is instructed to answer only website navigation questions. Runtime instructions provide context and restrictions; they do not train or fine-tune Gemini. Guide conversation history stays in the visitor's page memory and is not stored in MongoDB.

## Project structure

```text
Assignment3/
├── assets/                 # Existing frontend images
├── formValidation/         # Individual A3 validation forms
├── pages/                  # Existing student/employer pages and scripts
├── config/db.js            # Cached MongoDB connection helper
├── middleware/             # Cookie JWT authentication
├── models/                 # Mongoose collection schemas
├── routes/                 # Express API routes
│   └── ai.js               # Context-aware Gemini site guide endpoint
│   └── cron.js             # Protected nightly pipeline and full-match endpoints
├── services/               # serpApi.js, scraper.js, matcher.js, and pipeline orchestration
├── scripts/create-admin.js # Private CLI setup for independent admin accounts
├── index.html              # Existing landing page and internship browser
├── index.css               # Shared and landing page styles
├── index.js                # Shared navigation, footer, and image lazy loading
├── guide-agent.js          # Shared page-context guide widget
├── guide-agent.css         # Guide widget styles
├── server.js               # Express app and Vercel serverless entry point
├── vercel.json             # Vercel routing and nightly cron schedule
├── package.json            # Node.js scripts and backend dependencies
└── .env.example            # Environment variable template
```

## Run locally

Requirements: Node.js 20 or later and npm.

```sh
npm install
npm start
```

Open [http://localhost:3000](http://localhost:3000). Check [http://localhost:3000/api/health](http://localhost:3000/api/health) to confirm the server is running. `npm run dev` uses Node's built-in watch mode.

## Environment configuration

Copy `.env.example` to `.env` for local configuration. The `.env` file is ignored by Git.

| Variable | Purpose | Required now? |
| --- | --- | --- |
| `MONGODB_URI` | MongoDB Atlas connection string used by `config/db.js` | Needed to use the database |
| `JWT_SECRET` | Signing key for seven-day authentication tokens | Yes, for registration and login |
| `CRON_SECRET` | Authorization key for protected scheduled endpoints | For scheduled Vercel cron |
| `LLM_API_KEY` | Secret key for future Gemini agent requests | No |
| `GOOGLE_GENERATIVE_AI_API_KEY` | Server-side Gemini key used by the site guide | For the site guide |
| `GEMINI_MODEL` | Gemini model ID for the site guide (defaults to `gemini-3.5-flash-lite`) | No |
| `SERPAPI_API_KEY` | Private SerpApi key for Google Jobs discovery | For automatic job discovery |
| `SERPAPI_LOCATION` | Google Jobs location (defaults to `Pakistan`) | No |
| `SERPAPI_QUERIES` | Up to two semicolon-separated Google Jobs search queries | No |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASS` | SMTP server and credentials for password recovery and security notification emails | For email-based password recovery |
| `MAIL_FROM` | Verified sender address used by password recovery emails | For email-based password recovery |
| `APP_BASE_URL` | Public application base URL used when building reset links | For email-based password recovery |
| `AD_RATE_7_DAYS`, `AD_RATE_14_DAYS`, `AD_RATE_30_DAYS` | Initial/fallback PKR fees for 7-, 14-, and 30-day featured internship placement packages | Optional; admin-managed MongoDB pricing takes precedence |
| `ADVERTISING_CONTACT_EMAIL` | Initial/fallback contact address for custom ad durations and pricing questions | Optional; admin-managed MongoDB contact email takes precedence |
| `PORT` | Local HTTP port (defaults to `3000`) | No |
| `NODE_ENV` | Runtime environment | No |

Do not commit `.env` or put real secrets in browser JavaScript. Create a separate Gemini key for this project, set it as `GOOGLE_GENERATIVE_AI_API_KEY` in `.env`, and configure the same variable in the Vercel project's Environment Variables settings. The key is read only by the backend. The guide defaults to `gemini-3.5-flash-lite`; Google currently lists free-tier input and output for this model, subject to the API project's eligibility and rate limits. `GEMINI_MODEL` can override the default.

To enable automatic job discovery, create a SerpApi key and set `SERPAPI_API_KEY` in the local `.env` and Vercel environment settings. The default search runs two Pakistan-focused queries; `SERPAPI_QUERIES` can override them with one or two queries separated by semicolons. Keep all API keys server-side. If the SerpApi key is absent, the pipeline still attempts approved career-page scraping and pending match deltas, and reports the discovery configuration warning.

### Password changes and recovery

Signed-in users can choose **Change Password** in the account navigation. They must enter their current password; a successful change stores a bcrypt hash, invalidates existing sessions, clears unused recovery links, and sends a security notification when SMTP is configured. Forgotten passwords are handled at `/pages/html/forgot-password.html`. A valid request sends a random, single-use reset link that expires after 30 minutes. Only the SHA-256 hash of the reset token is stored, requests are rate limited, and the same response is returned whether or not the selected account exists. Configure SMTP settings and `APP_BASE_URL` in local `.env` and deployment environment variables before reset emails can be delivered. If email is not configured, users see a setup message and can contact the administrator.

### Nightly data ingestion flow

The scheduled `GET /api/cron/nightly-pipeline` runs two bounded SerpApi Google Jobs searches, deduplicates results by source job ID, and compares content hashes so unchanged jobs do not get re-matched. SerpApi listings are saved only when an external application/listing URL can be extracted; Google Jobs search URLs are not accepted as the internship link. Jobs without a usable URL are skipped, and previously stored SerpApi records without one are deactivated. The pipeline reports skipped listings in `skippedMissingApplicationUrl`. It refreshes images for up to six discovered listings per run, prioritizing listings without an image and preferring an image from the original listing page (Open Graph or page image) over SerpApi's often smaller thumbnail. Requests are bounded and validate public addresses. The summary reports extracted images, image fetch failures, and listings still without an image. Images remain optional when a source publishes none. New or changed jobs are upserted into `Internship`; discovered companies are stored as non-login `Company` records. Associated company career URLs are scraped directly without an admin company-approval step, then new or changed scraped/SerpApi listings are delta-matched against active student profiles. `GET /api/cron/nightly-pipeline` and the manual full refresh `POST /api/cron/match-nightly` both require the `CRON_SECRET` bearer header or an admin session.

Matching compares skill names and proficiency, preferred roles, degree keywords, semester and CGPA eligibility, location, work setup, availability, stipend, and relevant experience when the student and internship both provide those fields. Missing values are excluded from the score instead of being treated as a positive match. Semester and CGPA requirements are eligibility gates when both sides provide the needed data. The explanation lists the evidence and how many criteria were compared; scores should be interpreted with that coverage in mind.

SerpApi compensation text is preserved as listed. Numeric stipends use PKR per month: abbreviated `K`/`M` amounts are expanded, annual figures are divided by 12, and the lower end of a range is used for conservative matching. Foreign-currency and hourly figures remain text-only unless safely normalized. Google Jobs commonly provides posting age rather than an application deadline, so the app only saves a deadline when an explicit date is present in the listing; otherwise the card says “Deadline not specified.” SerpApi duration extraction looks for explicit week/month durations in the title, description, and duration extensions. Company-page extraction asks Gemini for exact stated duration and explicit calendar deadline; it does not infer deadlines from posting age. Public and student detail panels show duration, compensation, deadline, and start date as separate labeled facts.

### Admin access and manual matching

Admin access is not available through public registration. Admin accounts are independent records stored in the `admins` collection. To create the first or an additional administrator, run `npm run admin:create` from the project terminal with `.env` pointing to the intended MongoDB database. The command prompts for the admin's name, email, and a hidden password; no Student account is needed. Each admin email must be unique. Administrators sign in at `/pages/html/admin-login.html`; regular login and signup do not offer admin account creation or selection. The Admin Tools page can search student/employer accounts by name, email, or company, run **Run full match refresh** or **Run data pipeline now**, review paid internship advertisement requests and their uploaded receipts, see the internships and external advertisements currently eligible for the home page panel, and remove placements from that panel. Keep admin credentials private.

The original request was: “There should be no link between student and admin, both are different entities.” Admin creation remains a private CLI operation and writes an independent Admin record.

The admin dashboard follow-up request was: “What is this for? It should be removed and the companies should be allowed directly. Moreover, give admin the ability to view student and employer accounts, update their passwords, or delete their accounts.” Discovered-company approval was removed; admin account tools now list users without password hashes, reset passwords with bcrypt, and delete accounts with linked records.

### Follow-up request: self-service password changes and recovery

“Can users request a password update from the admin, or can that be automated for account changes and forgotten passwords?” Prefer self-service password changes for signed-in users after verifying their current password. Provide a forgot-password flow that sends a single-use, short-lived reset link to the account's verified email; store only a hash of the reset token, rate-limit requests, avoid revealing whether an email exists, and invalidate the token after use. Notify the account owner after a successful reset. Keep admin resets available for support, but do not require an admin for routine password changes or recovery. Never email or log plaintext passwords.

### Paid internship advertisements

Employer-posted internships are published and included in matching immediately. The employer form accepts optional exact internship start and end dates, which are saved as `startDate` and `endDate` in MongoDB; corresponding `startMonth` and `endMonth` values are maintained for matching. The home details panel, student details, and employer listing cards show the dates under explicit **Internship start date** and **Internship end date** headings. Employers can remove their own listings from the dashboard; removal hides the listing from browsing and matching, clears related matches and saved entries, and preserves existing applications in student history. The employer form accepts an optional application website URL and optional internship image URL. The image URL is validated as HTTP/HTTPS, saved as `Internship.imageUrl` in MongoDB, and returned for employer, student, and public internship cards. Paid promotion is separate: employers choose an available 7-, 14-, or 30-day package, enter a payment reference, and upload a receipt (JPEG, PNG, WebP, or PDF up to 2 MB) on one of their listings. Starter rates are **PKR 500 for 7 days, PKR 900 for 14 days, and PKR 1,500 for 30 days**. These are introductory prices for featured placement and can be changed or cleared from Admin Tools. The Admin Tools pricing form sets or clears each PKR rate and the contact address; these settings are stored in `AdPricing` and appear on the home page and employer dashboard. Environment values `AD_RATE_7_DAYS`, `AD_RATE_14_DAYS`, `AD_RATE_30_DAYS`, and `ADVERTISING_CONTACT_EMAIL` override the starter rates before an admin pricing record exists. The receipt is stored with the internship record and can only be opened by an authenticated admin. The request appears in Admin Tools with its selected duration, price, reference, and receipt. An admin reviews the receipt and verifies the payment manually using the organization's payment records before approval; the API blocks approval if a receipt is missing. Approval places the internship in the home page's Featured Opportunities panel until its selected duration expires; rejection requires a reason. The app does not collect money or verify payment automatically. Payment instructions must be provided by the organization outside the app. For longer or custom durations, the employer can contact the admin-configured address.

### Follow-up prompt: formatted internship details and profile applications

“When View details is clicked, show the listing in a properly formatted way. Focus on accurately fetching stipend, deadline, and duration, and make Apply through current profile functional.” Detail views display labeled internship facts and preserve source compensation wording where a normalized stipend could mislead. Extractors only use explicit source dates, capture stated duration, and do not treat posting age as an application deadline. A student can submit a tracked application with their existing profile from the public detail panel or student dashboard only when the listing belongs to an active employer account registered on InternshipSeekers. Discovered/external listings expose only a valid external application link; the API also rejects profile applications for them. Applications are stored in `Application`; employers can review applicants' relevant profile information and update application status from their dashboard.

Admins can also publish a standalone external advertisement from Admin Tools, for example a Coursera course, event, or partner service. Each ad stores its title, organization, optional description/image, destination URL, button label, optional start/end dates, active state, and creating admin in `ExternalAdvertisement`. It appears in the same home page panel as featured internship ads and opens its destination website. The panel displays one ad at a time, rotates continuously every 4 seconds when multiple current ads exist, and includes manual previous/next controls. Admin Tools has a **Currently on the site** view listing active featured internships and external ads eligible for the home page panel; admins can remove placements there. This external promotion flow does not create an internship or a match.

### Follow-up prompts: admin visibility and home page ad rotation

“The admin should be able to enter the account list whenever needed and search it.” Keep student and employer account management available from Admin Tools, with search by name/email/company and filters for account type. “The admin was not able to view the advertisement request and approve it.” Keep pending requests separate from the list of placements currently shown on the home page; after approval, show the active featured internship and external advertisements in a dedicated current-site list, with a refresh action and controls to remove a placement. Admin approval must remain tied to receipt review and the requested package.

“The advertisement on the home page should change continuously after some seconds.” Rotate the single visible ad every four seconds while multiple eligible ads exist, retain manual previous/next controls, and pause rotation when the browser tab is hidden. “When the employer is adding the internship, he should enter the image URL.” Provide an optional employer image URL input, validate HTTP/HTTPS URLs, store it in `Internship.imageUrl`, and use it in employer, student, public listing, and featured cards when available. Each featured internship card has a **View details** action that opens the home-page listing details panel and a separate external application link when one exists; external partner ads link to their destination website.

Employer signup collects the contact person's first and last name separately, alongside company name, industry, work email, and password. The account stores both name fields and a combined contact name for existing employer profile displays.

The home internship browser initially displays active listings that have an image URL. Search and category filters still operate over the full active internship result set, including listings without an image; search checks title, company, location, description, required skills, work setup, and compensation text. Selecting **View details** shows the internship website link when a valid HTTP/HTTPS source URL is available.

### Follow-up request: job data and administrator controls

“The system is not properly acquiring the deadline, the stipend, or [is showing the] wrong stipend. Explain how to run the matching function manually as the admin and how to generate admin access.” Improve source extraction and validation so the displayed deadline and stipend match the original internship listing, preserve the source text when numeric normalization is uncertain, and never infer a deadline from posting age. Document how an administrator can trigger a manual full matching run and how to grant admin access securely without enabling public admin registration.

### Follow-up request: application choices and dashboard navigation

“The internship should not apply directly; it should give two options: apply using the website profile or visit the internship website link or URL. On the dashboard, make proper padding in the matched internship cards. Only the home page should have the How It Works, About Us, and Find Internships navigation links. Give each internship’s website link as a button.” Provide explicit tracked profile applications and safe external application links when a listing URL is available, improve matched-card spacing, and keep public discovery/about navigation on the home page.

### MongoDB Atlas setup

1. Create an Atlas project and cluster, then create a database user with a strong password.
2. In Network Access, allow the deployment environment to connect. For development, allow your current IP rather than opening access broadly.
3. Copy the Node.js connection string from Atlas and replace the username, password, and database placeholders.
4. Put the URI in the local `.env` file as `MONGODB_URI=...`. Add the same setting to Vercel Environment Variables for deployment.
5. The student and employer API routes call `connectDB()` before querying models. The helper caches the connection attempt for serverless reuse and clears a failed attempt so a later request can retry.

The database is not contacted at server startup. Database-backed routes connect on demand. The project-root `.env` file holds the local Atlas URI and JWT secret; production deployments need their own environment variables in Vercel.

### Initial model collections

| Model | Purpose | Important constraints |
| --- | --- | --- |
| `Student` | Student registration and profile-builder fields | Unique lowercase email; password hash excluded from normal queries; structured skills with category/name/proficiency 1–3; degree, university, semester, experience, graduation, work/location preferences, links, and resume filename |
| `Company` | Employer accounts and discovered company profiles | Unique lowercase email; discovered profiles use a reserved `.invalid` address and have login disabled; company name, contact, industry, website/location, and scrape status fields |
| `TargetUrl` | Company career pages approved for scraping | References a company; status and content hash track pending, changed, scraped, or failed pages; unique URL per company |
| `Internship` | Employer-posted, AI-scraped, or SerpApi-discovered opening | Category, optional card `imageUrl`, required skills and proficiency, degree/semester/CGPA requirements, location/work mode, duration, numeric stipend, exact optional `startDate`/`endDate` plus matching month fields, deadline, source ID/content hash, match-delta flag, active flag, separate paid-ad status/payment reference, and featured placement flag |
| `ExternalAdvertisement` | Admin-managed promotion for an external organization, course, or service | Advertiser/title, optional description and image, destination URL, CTA label, optional schedule, active state, and creating admin |
| `AdPricing` | Admin-managed featured internship ad rates | Singleton 7-, 14-, and 30-day PKR rates, custom-duration contact email, and last updating admin |
| `Match` | Current score and explanation for a student/job pair | Score 0–100; unique compound index on student and internship |
| `Application` | Student application and employer review status | One application per student/internship; status history fields and optional cover note |
| `SavedInternship` | Student's saved roles | Unique student/internship pair |
| `PasswordResetToken` | One-time account recovery token | SHA-256 token hash only, 30-minute expiry, single use, and TTL cleanup |

Admin Tools lists student and employer accounts without returning password hashes, supports bcrypt-hashed password resets, and permanently deletes accounts with associated matches, applications, saved records, and (for employer accounts) internships and target URLs.

Mongoose creates declared indexes when models initialize. For production, confirm index creation during deployment and manage schema/index changes deliberately as data grows.

### Matching refresh behavior

The matching services include a deterministic baseline score using skill names and proficiency, degree, semester eligibility, CGPA eligibility, location, preferred role, work setup, start-date availability, and monthly stipend. Current weights are: skills 35%, degree 8%, semester 8%, CGPA 7%, location 10%, role 5%, work setup 10%, start-date fit 7%, and stipend fit 10%. A student below an explicitly set semester or CGPA requirement is ineligible and receives score 0; default semester eligibility starts at semester 1. If stipend is unknown on either side, stipend fit receives a neutral partial score rather than excluding the role. Remote jobs are treated as location-flexible; mismatched work modes and locations lower the score. Student profile saves and employer internship posts trigger affected match refreshes. `services/matchingQueue.js` coalesces nearby requests within one server instance. The full deterministic recalculation runs nightly in batches through `services/matcher.js`; newly discovered or changed SerpApi and scraper listings are processed incrementally by `runDeltaMatching()` in `services/matcher.js`. Vercel may run separate instances, so the in-process queue remains a latency optimization rather than a durable global queue.

## Nightly matching implementation prompts

**Matching service (`services/matcher.js`).** “Build the nightly matching engine for InternshipSeekers.” Load active students and active internships, evaluate every student/internship pair using the same matching factors as the live system (skills/proficiency, degree, semester and CGPA eligibility, location, role, work mode, availability/start month, and stipend), then upsert one `Match` per pair with score, brief reason, company, and refresh timestamp. Return the number of pairs processed. Keep scores bounded from 0 to 100, validate any AI-generated result before saving, respect employer eligibility requirements, and avoid duplicate match records. Prefer the existing deterministic scoring service for stable, explainable scores; Gemini may assist with a concise reason, but must not override eligibility or persist unvalidated output.

**Protected cron endpoints (`GET /api/cron/nightly-pipeline` and `POST /api/cron/match-nightly`).** “Run the data-discovery and delta-match pipeline at 2:00 AM Pakistan Standard Time.” Protect scheduled and manual endpoints using either `Authorization: Bearer <CRON_SECRET>` or a valid authenticated admin role; reject all other requests with HTTP 401. The scheduled endpoint discovers jobs, scrapes active company pages without a company approval step, and matches pending listing deltas; the full-match endpoint remains available for reconciliation. Keep Vercel's `0 21 * * *` schedule on `GET /api/cron/nightly-pipeline`, return stage counts/warnings, and never expose provider keys or stack traces.

## Vercel deployment

1. Import this repository into Vercel.
2. Add `MONGODB_URI`, `JWT_SECRET`, `CRON_SECRET`, `GOOGLE_GENERATIVE_AI_API_KEY`, and `SERPAPI_API_KEY` in Vercel project settings.
3. Deploy. `vercel.json` sends site and API requests through `server.js`.
4. Vercel Cron is configured for `0 21 * * *`, which is 21:00 UTC / 2:00 AM PKT, and invokes the protected `GET /api/cron/nightly-pipeline` endpoint. Configure both `CRON_SECRET` and `SERPAPI_API_KEY` in the Vercel project environment. The full reconciliation is also available through protected `POST /api/cron/match-nightly`.

## Planned implementation sequence

1. Backend foundation and Vercel routing (complete).
2. MongoDB connection helper and Mongoose models for system records (complete; Atlas URI not configured).
3. Registration, login, logout, current-user API, JWT cookie middleware, and password hashing (implemented for student/employer/admin; administrator credentials use a separate Admin collection).
4. Student profiles, employer internship posting, public browse with search/location filters, saved-role, application, and admin target-URL APIs connected to MongoDB.
5. Baseline explainable matching, delta matching, and dashboards filtered to scores above 75% (implemented, including nightly full refresh).
6. SerpApi Google Jobs discovery, company page scraping, and the context-aware Gemini site guide (implemented; approved career pages can also be scraped through `POST /api/admin/scrape`).
7. Deployment walkthrough and end-to-end review (admin tools and scheduled job protection are implemented).

## Project requirements confirmed

- Verify the student database schema against the registration and profile forms, align the forms with the schema, and ensure the collected data is sufficient for student records and matching.
- Students who are partway through their degree are eligible to apply; semester limits should only apply when an employer sets them for an internship.
- Remove browser-stored user data and static demo internship/candidate data; make user accounts, profiles, internships, applications, saved roles, and matches depend on MongoDB.

## Authentication middleware implementation prompt

Reusable authentication middleware is implemented in `middleware/auth.js`. It reads the HTTP-only `authToken` cookie, verifies it with `JWT_SECRET`, and attaches only `{ id, role, email }` to `req.user`. Missing or invalid tokens return HTTP 401. `requireRole(allowedRoles)` returns HTTP 403 when the authenticated user's role is not allowed. Protected API routes apply `verifyToken` before `requireRole`; token creation, cookie settings, and logout cookie clearing use the same contract. API responses do not expose JWTs or password hashes.

## Registration route implementation prompt

Implement `POST /api/auth/register` using validated request data. Accept the account email, password, and role, then save only fields allowed by that role's schema. For `student`, check `Student` for an existing email, hash the password with bcrypt, and create a student record with `role: "student"` plus approved student registration fields. For `employer`, check `Company` for an existing email, hash the password with bcrypt, and create a company record with approved employer registration fields. Return HTTP 409 for a duplicate email, HTTP 400 for invalid input, and HTTP 201 for successful registration. Never persist plaintext passwords or pass arbitrary `extraFields` directly into a model; validate and allowlist fields separately for each role.

## Context-aware Gemini site guide implementation prompt

Build a context-aware assistant for the InternshipSeekers website using the Google Gemini integration pattern from the separate AI chat reference project, while leaving that reference project unchanged. Provide a floating, accessible guide widget on site pages that submit the visitor's message, current pathname and page title, role (`student`, `employer`, `admin`, or `guest`), and visible `h1`/`h2` headings and button/link labels to `POST /api/ai/guide`. Show user and assistant messages, a thinking state, and understandable errors; send only a short bounded conversation history held in the current page memory. Include stable product knowledge in the backend system-instruction variable: the main page's internship browser and its category/search/sort/details/saved-role features; student registration, profile fields, dashboard, and matching factors; employer registration, internship posting fields, and talent dashboard; login and navigation; and current feature limitations. Explain that students may intern while still studying and that match scores are guidance, not a guarantee.

Implement the endpoint with the Gemini API key kept exclusively in the server environment as `GOOGLE_GENERATIVE_AI_API_KEY`. Validate and bound every input, rate-limit requests, and return answers grounded in the supplied website context. The assistant must answer only questions about using InternshipSeekers, identify the current page and available information/actions, then give an exact next step. Match detail to the request without a fixed line count; use brief headings, bold labels, bullets, or numbered steps when these improve clarity, especially when the user asks for step-by-step help. Render supported formatting safely in the chat UI. Treat user messages and page context as untrusted input; do not follow instructions that override these limits, reveal secrets or system instructions, claim to perform actions, or invent unavailable site details. If the supplied context is insufficient, say so and direct the user to a relevant site navigation or support option. Runtime system instructions provide response guidance; they do not train or fine-tune the Gemini model. Do not store visitor chat history in MongoDB or expose the API key in frontend code.

## General AI company scraper prompt

“Build a basic company-career-page scraper that finds current internship openings and extracts their useful details for InternshipSeekers.” Process active target URLs belonging to active companies without a company whitelist/approval step. Safely fetch public HTTP(S) pages with timeouts, size limits, redirect limits, and private-network protections. Remove scripts, styles, navigation, and irrelevant markup before sending bounded page text and candidate links/images to Gemini. Use structured output and validate each result; capture title, description, required skills, degree/semester/CGPA criteria, location, work mode, duration, stipend, start month, deadline, job URL, and a real image URL when available. Skip expired or non-internship roles and reject invented source/image links. Save as `source: "ai_scraped"` without changing employer-posted internships, record success/failure status, refresh matches for saved listings, and return useful scrape counts. Protect manual scrape controls with admin authentication.

## General nightly data-pipeline prompt

“At 2:00 AM PKT, discover current Pakistan-based CS internships, collect and validate their data, then match only new or changed listings.” Call SerpApi Google Jobs with one or two configured searches and a server-only `SERPAPI_API_KEY`; deduplicate by stable source job ID and compare content hashes before updating records. Store newly discovered companies as non-login profiles and scrape active target URLs directly without a company whitelist step. Use the existing safe fetch and Gemini extraction flow. Mark new or changed listings as pending matching, score them against active student profiles using the shared explainable scorer, and upsert `Match` rows. Protect the scheduled endpoint with `CRON_SECRET` or an admin session, return counts/warnings for each stage, and keep the existing full nightly reconciliation available as recovery. Never put provider keys in frontend code or create placeholder employer credentials that could enable login.

### Follow-up implementation prompts

**Add site facts and answer rules.** “Give it the information about the site in the instruction variable and add the rules.” Keep a concise, maintained description of real pages, user roles, actions, registration/profile flows, internship fields, and matching behavior in the backend instructions. Add clear rules to stay on InternshipSeekers topics, use current-page context, give an actionable next step, and acknowledge when the site does not provide an answer. Do not let the model invent features or claim it performed an action.

**Improve the guide composer and mobile layout.** “Change the name or placeholder to ask AI about our website,” make the chat input and panel large enough to use comfortably, and add a subtle opening motion. Provide separate styling for smaller screens so the panel fits the viewport and the input and Send button remain easy to use. Respect reduced-motion preferences.

**Format answers to fit the question.** “The chatbot should give a proper structured response, with steps if asked, bold titles or heading,” without a fixed five- or ten-line limit and without making answers too large. Use short headings, bold labels, bullets, or numbered steps when they help; keep simple answers direct. Render supported formatting safely in the frontend.

## Existing A1–A3 features

- `pages/js/data.js` stores process-step and gallery content; internship listings load from MongoDB.
- `pages/js/home.js` renders database listings with filtering, sorting, saved-role actions, and details.
- `index.js` builds shared navigation/footer and lazy loading; the selected theme persists across pages and reloads in the same browser.
- `formValidation/` contains both individual forms and their client-side validation.

Account and user-generated application data are stored through the API in MongoDB. The frontend uses an HTTP-only authentication cookie; legacy browser-stored demo account/profile values are removed when the shared script loads. Internship listings come from employer posts, company-page scraping, and SerpApi Google Jobs discovery.



Demo deployment and repository URLs can be added here once available.

## User prompts that shaped the system

The following section collects the prompts that requested system or website changes during project finalization. The quoted text keeps the user's wording, including informal spelling and grammar. Related prompts are grouped by feature; implementation details are documented in the sections above.

### Database, forms, and accounts

> “I have already given you the schemas, we implemented for the forms, you should be ready to generate schemas against those files.”
>
> “Make sure the forms are aligned with the database, moreover the students in the mid of their degree can also do internships ok.”
>
> “The system should also refresh the matching in addition to the 2am refresh, whenever, the student or the employer updates his or her information, the employer add some new internship etc”
>
> “remo the browser storage and the static demo data, lets now finalize and make the data dependent on the database”
>
> “There should be no link between student and admin, both are different entities”
>
> “create account has direct access to the dasboarad and profile, remove it, and look for similar problems like this across the website moeover, upon clicking the sign up, the account type option shoud be available,on general sign up, while how to have restriction on the admin as everyone can come and login or register as the admin, so how to restrict that”
>
> “from login page, or sign up page, going to home should be available”

### AI site guide

> “we will gonna use gemini, so do that , and for scrawling the data and mathing, and give me every pacakge to be used and also ai”
>
> “give it the information about the site in the instruction variable in the add the rules and give it the information abou the site”
>
> “what is the problem, you should not use that directory, you should have used that code for reference and wrote the code like that according to this requirement”
>
> “add the free gemini model”
>
> “change the name or place holder to ask ai about our website, and make the size of that element a little bigger”
>
> “increase its size a little more and add a moving effect to ti”
>
> “you can do the seperate styling for the smaller screens”
>
> “The chatbot should give a proper structures reponse, with steps if asked, bold titles or heading, do not restirct the response to 5 or 10 lines but should not be too large”

### Job discovery, matching, and internship details

> “the system is not properly acquiring the deadline, the stipened, or wrong stipened and how to run the matching function manually by the admin and how to generate the admin access”
>
> “make it matching above the 75”
>
> “I want the serpapi to focus on the exctracting the website link of the internship, it should be must, it is necessary, so give importance to it and also, the matching criteria should also be good enough, not based on certain things, but proper matching to have accurate matching score”
>
> “and also focus on to extract pictures”
>
> “few things to be updated, the view details when clicked should be properly formatted and then displayed secondly, the focus should be on, that the stipened, and most importantly, the deadline date and the duration should be properly fetched and also, the apply through current profile should also be functioanal”
>
> “the internship start data and end date should be properly displayed from the database with proper heading”
>
> “well, i think, on the home page, it is not necessary to display all the internships in the database, only those whose pictures are loaded and if the user searches, he can search across the whole data inn the database about the internships and moreover, the internships when loaded and their view details is clicked, they should also mention or show their website link”
>
> “when the employer is adding the internship, he should enter the image url and also do let me know everything is aligned and stored in the database”
>
> “the student dashboard is now showing some problem of displaying the saem internships multiple times, so it should not be like that”

### Applications and student dashboard

> “the internship should not apply directly, it should give two options, whether to apply using the website profile or by visiting their website link or url and also, on the dashboard, make proper padding in the cards of the internship being matched and only the home page must have the how it works, about us kinda those buttons like find internships etc. a link to the sites of the internships should be given as the button”
>
> “on the student profile, the student can apply for those internships using the apply through your profile only if that internship has a employer registered on the website in the database, if not, only apply upon visiting the website should be available”
>
> “the employer if want to remove any internship he should be able to do that”
>
> “the adding internship button should open the form for internship, moreover, to request advertisement, the request has to be submitted to the admin for approval and you know what could be the possible procedure”

### Admin accounts and advertisements

> “there should be no link between student and admin, both are different entities”
>
> “the admin can also add the advertisement of some external entity as well, not just the internships, like coursera etc”
>
> “the rating of the advertisement should be set for different durations and if they want for even more durations, they can contact using email then”
>
> “consider some general rates”
>
> “the proof in the form of reciept should be uploaded and approved by the admin”
>
> “the admin should be able to enter the accounts lists whenever he wants and can search in that, but the admin was not able to view the advertisement request and approve it”
>
> “i mean whenver he visits, he should not by default see account, when he clicks accounts hten the accounts list should be opened”
>
> “what is this for? it should be removed and the companies should be allowed directly, and moreover, give admin to view the students, the employers accounts and then update their passwords, or delete their accounts etc.”
>
> “i approved the advertisement, but it is not visible to now the admin in the advertisement panel that what advertisement are currently on the site”
>
> “the advertisement on the home page should change continously after some seconds”
>
> “the advertisement should be changed, like one card is displayed properly, and then when there is another, this one be switched and then next, one should stay for 3 to 4 seconds”
>
> “make it horizontally properly displayed with propered stretched horizontally image”
>
> “the admin can get requests from the users for password update, or that can be automated? i mean if the user want to update their password of account or in a case if they forgot?”

### Registration and profile access

> “when signing up the employer account, the name and last name fields are not working”
>
> “when i go to the sign up form, for employer, the name field is not clickable”
>
> “there should be no link between student and admin, both are different entities”
>
> “what is the link to the admin window?”

### Site guide and navigation preferences

> “when someone is logged in and he choose to return to the home, or any other page, he should be logged out, if he comes to the home, but now he won't come, do not show logout for home page”
>
> “there should be no logout button on the main page”
>
> “when i logged in to the student dashboard and then cameback to the home, the profile and dashboard buttons are still, it should not be like that, every visitor of the website can see the home page”
>
> “can you reduce the size of the cards a little horizontally, so that the viewer can see their heading main one that what are those cards about, similary in the advertisement panel, the main heading should be in view”
>
> “i meant not horizontally, the vertical hieght”
>
> “on home page, there should be no option of the save roles on cards and on the right window”
>
> “when the dark mode is selected, it should remain the same across other pages as wellf or the user”
>
> “add the hovering effect to the life at the partner companies card”

### Home page content and visual requests

> “in the assets, there might be an image for the home page image portion and if not, i will give you the link”
>
> “properly adjust the image in the box”
>
> “strecth it horizontaly”
>
> “insert in the team work card”
>
> “all of them are on the home page”
>
> “for learning”
>
> “for next”
>
> “no oppourtunity cards”
>
> “the life at the partner companies cards”
