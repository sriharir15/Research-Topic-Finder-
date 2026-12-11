# PROJECT: RESEARCH TOPIC FINDER

You are an experienced frontend developer and UI/UX designer.

Build a complete, polished and responsive website for the following internship assignment.

### Official task

"Create a system that helps researchers find relevant and trending research topics."

IMPORTANT: This is a SMALL internship project. Do not overengineer it.

The objective is to build a simple, professional website that completely fulfils the assignment requirements.

Do not build a SaaS platform or introduce unnecessary complexity.

---

## 1. TECHNOLOGY

Use:

- HTML5
- CSS3
- Vanilla JavaScript
- OpenAlex API for research data

Do not use:
- React
- Next.js
- TypeScript
- Unnecessary backend services
- Authentication
- Database
- Paid APIs
- Complicated application architecture

Keep the project lightweight and easy to understand.

---

## 2. DESIGN

Create a modern, clean and professional research discovery website.

Design direction:

- Minimal and professional.
- Light background.
- Beautiful typography.
- Consistent spacing.
- Clean cards.
- Subtle borders and shadows.
- Smooth hover interactions.
- Professional color palette.
- Responsive layouts.

The website should look like a real research discovery platform, not a basic HTML college assignment.

Create an intuitive interface that researchers can understand immediately.

---

## 3. WEBSITE STRUCTURE

Build a polished single-page website with the following sections.

### A. Navigation

Include:
- Logo: Research Radar
- Home
- Explore Research
- Trending Topics
- About

Navigation links should scroll to their corresponding sections.

### B. Hero Section

Create an attractive hero section.

Main heading:

"Discover What's Next in Research."

Supporting text:

"Explore emerging research topics, discover relevant publications and identify the ideas shaping tomorrow."

Include a prominent research search bar.

Allow users to search using:
- Keywords
- Research subjects
- Research domains

Include a search button and appropriate interactions.

### C. Trending Research Topics

This is a mandatory feature.

Display research topics that are currently gaining attention.

Example categories:

- Artificial Intelligence
- Generative AI
- Healthcare Technology
- Climate Change
- Renewable Energy
- Cybersecurity
- Quantum Computing
- Machine Learning

Use actual OpenAlex publication metadata to identify research activity.

Where possible, compare publication volumes across two equivalent time periods to calculate publication growth.

Show:

- Topic name.
- Research domain.
- Publication count.
- Growth percentage.
- Trending indicator.

Do not invent statistics or display hardcoded growth percentages as real data.

Keep the analysis simple and transparent.

If live trend data cannot be retrieved, clearly indicate that rather than manufacturing results.

### D. Research Results

When users search for a topic, display matching research papers.

Each result should show:

- Research paper title.
- Authors.
- Publication date.
- Abstract or abstract preview.
- Citation count, when available.
- Research category, when available.
- Source link.
- DOI, when available.

Allow users to open the original research publication.

Use clean research result cards.

### E. Research Filters

Include basic filters:

- Research domain.
- Publication year or date range.
- Sort by newest.
- Sort by citations.

Make sure the filters actually work.

### F. About Section

Briefly explain the purpose of Research Radar and how it helps researchers discover relevant research directions and emerging topics.

### G. Footer

Include:
- Application name.
- Short description.
- Data source attribution to OpenAlex.
- Copyright information.

---

## 4. OPENALEX API INTEGRATION

Use:

https://openalex.org/

API documentation:

https://help.openalex.org/api/

Use the OpenAlex Works API to retrieve scholarly publications.

Before implementation, verify the current API documentation and the correct request parameters.

Implement:

- Research paper search.
- Recent publications.
- Publication date filtering.
- Citation information.
- Topic information.
- Publication count retrieval for trend analysis.

Handle missing abstracts and optional metadata safely.

Use real API responses.

Do not hardcode fake research papers into the production experience.

Implement basic:
- Loading states.
- Empty states.
- API error messages.
- Retry functionality.

Keep API usage reasonable and cache results where useful.

No paid API subscription should be required.

---

## 5. FUNCTIONAL REQUIREMENTS

Verify that:

1. Search works.
2. Search results come from OpenAlex.
3. Trending topics load correctly.
4. Topic cards can initiate a search.
5. Filters work.
6. Sorting works.
7. Publication links open correctly.
8. Loading indicators work.
9. API errors are handled gracefully.
10. Responsive navigation works.

Every visible button must have a purpose.

Do not leave placeholder functionality.

---

## 6. RESPONSIVE DESIGN

The website must work properly on:

- Desktop.
- Laptop.
- Tablet.
- Mobile.

Test these viewport sizes:

- 1440px
- 1280px
- 768px
- 390px
- 360px

Prevent horizontal overflow and overlapping elements.

---

## 7. TESTING AND LIGHTHOUSE

Perform practical testing.

Use:
- Browser testing.
- Manual functional testing.
- Google Lighthouse.

Official Lighthouse repository:

https://github.com/GoogleChrome/lighthouse

Lighthouse CI repository:

https://github.com/GoogleChrome/lighthouse-ci

For this small project, use the Lighthouse CLI or Chrome DevTools Lighthouse audit.

Do not build a complicated CI infrastructure just for this assignment.

Run a production-build Lighthouse audit and record:

- Performance.
- Accessibility.
- Best Practices.
- SEO.

Target scores:

Performance: 90+
Accessibility: 95+
Best Practices: 95+
SEO: 95+

These are targets, not assumed results.

Inspect the audit and fix any significant issues.

Also check:
- Browser console errors.
- Broken links.
- Failed requests.
- Responsive layout problems.
- Missing metadata.
- Accessibility issues.

---

## 8. SCREENSHOTS

MANDATORY.

After completing the website, run it in the browser.

Take actual screenshots of the finished application.

Save them inside:

screenshots/

Required screenshots:

1. desktop-homepage.png
2. desktop-trending-topics.png
3. desktop-search-results.png
4. mobile-homepage.png

Use actual rendered website screenshots.

Do not generate mockups or artificial representations.

Inspect the screenshots and correct any visual problems before final delivery.

---

## 9. PROJECT FILES

Keep the project simple.

Expected structure:

research-topic-finder/
│
├── index.html
├── style.css
├── script.js
├── README.md
│
└── screenshots/
    ├── desktop-homepage.png
    ├── desktop-trending-topics.png
    ├── desktop-search-results.png
    └── mobile-homepage.png

You may create a small number of additional files when genuinely necessary.

Do not create unnecessary documentation or architecture files.

---

## 10. README

Create a proper README.md containing:

- Project title.
- Project description.
- Features.
- Technology used.
- OpenAlex API information.
- Installation and running instructions.
- Screenshots.
- Testing details.
- Known limitations.

Keep it understandable for an internship project submission.

---

## 11. FINAL EXECUTION INSTRUCTIONS

Follow this sequence:

1. Inspect the project directory.
2. Create the basic project files.
3. Build the complete website.
4. Connect the OpenAlex API.
5. Implement search and trending functionality.
6. Make the website responsive.
7. Run the application.
8. Test all major features.
9. Run Lighthouse.
10. Fix identified issues.
11. Capture actual desktop and mobile screenshots.
12. Create the README.
13. Provide a final completion report.

Do not stop after creating the HTML.

Do not stop after creating the design.

Actually run the website and verify its functionality.

Do not claim successful testing unless the tests were performed.

Do not push anything to GitHub without permission.

If the API is temporarily unavailable, implement graceful error handling and complete the remaining work using clearly identified test fixtures during testing.

### FINAL OBJECTIVE

Deliver a small, beautiful, functional and responsive Research Topic Finder website that completely satisfies the internship assignment.

Keep it simple. Focus on the actual requirements. Finish the entire project in one execution.