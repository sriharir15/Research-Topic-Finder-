# Research Radar – Research Topic Finder

A small, single-page website that helps researchers **find relevant and trending research topics**. It reads live publication metadata from the [OpenAlex](https://openalex.org/) API, shows which topics are growing fastest, and lets you search, filter and open the underlying papers.

> Internship assignment: *"Create a system that helps researchers find relevant and trending research topics."*

![Desktop homepage](screenshots/desktop-homepage.png)

## Features

- **Trending Research Topics** – 8 topic cards (AI, Generative AI, Machine Learning, Healthcare Technology, Climate Change, Renewable Energy, Cybersecurity, Quantum Computing). Each shows the research domain, publication count, growth % and a Trending / Stable / Cooling indicator. All numbers are counted live from OpenAlex; nothing is hardcoded.
- **Search** by keyword, subject or domain from the hero search bar, example chips or a trending card.
- **Research results** – title, authors, publication date, abstract preview (expandable), citation count, research category, source link and DOI. "View publication" opens the original paper in a new tab.
- **Filters that work** – research domain (OpenAlex fields), from/to year, sort by relevance, newest or most cited, plus "Load more" paging.
- **Recent publications** feed shown by default (newest first, future-dated records excluded).
- **Robust states** – loading skeletons, empty state, readable API errors, automatic retry when OpenAlex rate-limits, and a Retry button.
- **Responsive and accessible** – tested at 1440, 1280, 768, 390 and 360 px; hamburger menu on small screens, skip link, keyboard focus styles, ARIA live status messages, reduced-motion support.

## How trends are calculated

For each topic the app asks OpenAlex how many works (articles, reviews, preprints) have a publication date in the **last 365 days** and in the **365 days before that**:

```
growth = (recent − earlier) ÷ earlier
```

`Trending` ≥ +10 %, `Stable` between −10 % and +10 %, `Cooling` below −10 %. The page also shows the total change across all of OpenAlex over the same two periods for context.

Seven topics are defined by OpenAlex's own topic classification (`primary_topic.id` / `primary_topic.subfield.id` filters). "Generative AI" has no matching OpenAlex topic, so it uses a title/abstract keyword filter. The domain label on each card is the most common OpenAlex *field* among that topic's recent works. If counts cannot be loaded, the card says so instead of showing made-up numbers. Results are cached in `localStorage` for 6 hours.

## Technology

HTML5 · CSS3 · vanilla JavaScript (no framework, no build step, no dependencies) · OpenAlex Works API.

## OpenAlex API

- Base URL: `https://api.openalex.org` – docs: <https://help.openalex.org/api/> (parameters verified against the current docs before implementation).
- Endpoint: `GET /works` with `search`, `filter`, `sort`, `per_page`, `page`, `select`, `group_by`.
- Filters used: `type`, `from_publication_date`, `to_publication_date`, `primary_topic.field.id`, `primary_topic.id`, `primary_topic.subfield.id`, `title_and_abstract.search`, `has_abstract`.
- Abstracts are rebuilt from `abstract_inverted_index`; missing abstracts and other optional fields are handled safely.
- No account or payment is needed. Anonymous use has a small shared daily budget and text search can be rate-limited at busy times (see *Known limitations*). A free key can be stored in your own browser (see *Using an API key*).

## Run it

No installation is needed. Any static file server works:

```bash
# from the project folder
python -m http.server 8080
# then open http://localhost:8080
```

(Opening `index.html` directly from disk also works in most browsers.)

## Using an API key (optional)

Get a free key at <https://openalex.org/settings/api>. To keep it out of the repository, open the site, press `F12`, and run this once in the Console:

```js
localStorage.setItem('researchRadar.apiKey', 'YOUR_KEY')
```

Reload the page. (Remove it with `localStorage.removeItem('researchRadar.apiKey')`.) Alternatively paste it into `CONFIG.API_KEY` in `script.js` for a private local copy, but do not commit it.

## Screenshots

| Trending topics | Search results | Mobile |
| --- | --- | --- |
| ![Trending topics](screenshots/desktop-trending-topics.png) | ![Search results](screenshots/desktop-search-results.png) | ![Mobile homepage](screenshots/mobile-homepage.png) |

## Testing

Tested in Chrome (via Claude in Chrome and Playwright) against the **live** OpenAlex API.

| Check | Result |
| --- | --- |
| Search returns OpenAlex results ("graph neural networks" → 916,966 works) | Pass |
| Trending topics load with real counts (all 8 cards) | Pass |
| Topic cards / chips start a search or domain browse | Pass |
| Domain filter (all 10 results in the chosen field), year range (never beyond the chosen end date), invalid range auto-corrected | Pass |
| Sort by newest / most cited (citations strictly descending) | Pass |
| Load more (10 → 20), abstract expand/collapse | Pass |
| Publication links open the DOI in a new tab (`rel="noopener noreferrer"`) | Pass |
| Loading skeletons, "OpenAlex is busy, retrying in Ns…" countdown, Retry button | Pass |
| Server error (500), network failure and empty result states | Pass – simulated by stubbing `fetch` in the page |
| Responsive: no horizontal overflow at 1440 / 1280 / 768 / 390 / 360 px | Pass |
| Mobile navigation: opens, closes on selection, lands exactly on each section, highlights the active section | Pass |
| Browser console | No JavaScript errors. The only entries are the browser logging OpenAlex `429`/`503` responses during rate-limiting. |

**Lighthouse** (CLI, Chrome headless, served from a local static server – the site has no build step, so the files served are the production files):

| Category | Mobile | Desktop | Target |
| --- | --- | --- | --- |
| Performance | 91 – 100 (varies run to run with API timing) | 100 | 90+ |
| Accessibility | 100 | 100 | 95+ |
| Best Practices | 96 | 96 | 95+ |
| SEO | 100 | 100 | 95+ |

Best Practices is 96 only because Chrome logs OpenAlex's HTTP 429 rate-limit responses as console errors. Issues found and fixed during auditing: a heavy header blur and shimmer animation, the trending grid being rendered twice, and a smooth-scroll drift caused by lazily loaded content.

## Known limitations

- **Anonymous text search can be rate-limited.** OpenAlex sometimes throttles keyless searches. The app waits and retries automatically and offers a Retry button; adding a free API key (see *Using an API key*) removes this. Note that a key placed in front-end code is visible to visitors, so use a free, revocable key only.
- **Growth is a simple two-period comparison.** Very recent papers are indexed with a delay, which can understate growth, and OpenAlex periodically reclassifies works into topics, which can inflate or deflate a topic's trend.
- **Topic definitions are curated.** Each card maps to a handful of OpenAlex topics (or a keyword match for Generative AI), so counts describe those topics rather than every paper that mentions the term.
- Search relevance, citation counts and metadata completeness are whatever OpenAlex provides; some works have no abstract or DOI.
- Basic OpenAlex paging stops at 10,000 results per query.

## Data attribution

Publication data comes from [OpenAlex](https://openalex.org/) (CC0). This project is not affiliated with OpenAlex.
