/* Research Radar – vanilla JS, OpenAlex Works API.
   Docs: https://help.openalex.org/api/  (verified before implementation) */
'use strict';

/* ------------------------------------------------------------------ */
/* Configuration                                                       */
/* ------------------------------------------------------------------ */
const CONFIG = {
  API: 'https://api.openalex.org',
  // Optional free OpenAlex API key (https://openalex.org/settings/api): 10x larger daily budget and no
  // anonymous search throttling. Best kept OUT of the repo: store it in your own browser once with
  //   localStorage.setItem('researchRadar.apiKey', 'YOUR_KEY')
  // (run that in the browser console on the site). Or paste it below for a private local copy; never commit it.
  API_KEY: '',
  PAGE_SIZE: 10,
  TYPES: 'article|preprint|review',   // works types counted and listed
  TREND_TTL_MS: 6 * 60 * 60 * 1000,   // trending cache lifetime
  SEARCH_TTL_MS: 10 * 60 * 1000,      // in-memory search cache lifetime
  REQUEST_TIMEOUT_MS: 25000,
  MAX_ATTEMPTS: 3,
  MAX_WAIT_S: 45,
};

// OpenAlex "fields" (second level of its topic hierarchy), used for the Research domain filter.
const FIELDS = [
  [11, 'Agricultural and Biological Sciences'], [12, 'Arts and Humanities'],
  [13, 'Biochemistry, Genetics and Molecular Biology'], [14, 'Business, Management and Accounting'],
  [15, 'Chemical Engineering'], [16, 'Chemistry'], [17, 'Computer Science'], [18, 'Decision Sciences'],
  [35, 'Dentistry'], [19, 'Earth and Planetary Sciences'], [20, 'Economics, Econometrics and Finance'],
  [21, 'Energy'], [22, 'Engineering'], [23, 'Environmental Science'], [36, 'Health Professions'],
  [24, 'Immunology and Microbiology'], [25, 'Materials Science'], [26, 'Mathematics'], [27, 'Medicine'],
  [28, 'Neuroscience'], [29, 'Nursing'], [30, 'Pharmacology, Toxicology and Pharmaceutics'],
  [31, 'Physics and Astronomy'], [32, 'Psychology'], [33, 'Social Sciences'], [34, 'Veterinary'],
];

// Topics shown in the trending section. `filter` is a real OpenAlex works filter:
// primary_topic.* filters use OpenAlex's own classification (cheap, reliable); Generative AI has no
// matching OpenAlex topic, so it uses a title/abstract keyword match. `query` is what a card click searches.
const TRENDING_TOPICS = [
  { name: 'Artificial Intelligence', query: 'artificial intelligence', filter: 'primary_topic.subfield.id:1702', basis: 'OpenAlex subfield: Artificial Intelligence' },
  { name: 'Generative AI', query: 'generative AI', filter: 'title_and_abstract.search:("generative AI" OR "large language model" OR "diffusion model" OR ChatGPT)', basis: 'Keyword match in title/abstract' },
  { name: 'Machine Learning', query: 'machine learning', filter: 'primary_topic.id:T12072|T12535|T11689|T10320|T10462', basis: '5 OpenAlex topics' },
  { name: 'Healthcare Technology', query: 'digital health technology', filter: 'primary_topic.id:T13243|T10912|T11396|T11636', basis: '4 OpenAlex topics' },
  { name: 'Climate Change', query: 'climate change', filter: 'primary_topic.id:T10471|T10439|T10119|T11333|T11244', basis: '5 OpenAlex topics' },
  { name: 'Renewable Energy', query: 'renewable energy', filter: 'primary_topic.id:T11007|T14444|T12271|T14481|T10905|T11276', basis: '6 OpenAlex topics' },
  { name: 'Cybersecurity', query: 'cybersecurity', filter: 'primary_topic.id:T12221|T13983|T10400|T10734', basis: '4 OpenAlex topics' },
  { name: 'Quantum Computing', query: 'quantum computing', filter: 'primary_topic.id:T10682|T10020', basis: '2 OpenAlex topics' },
];

/* ------------------------------------------------------------------ */
/* Small helpers                                                       */
/* ------------------------------------------------------------------ */
const $ = (sel, root = document) => root.querySelector(sel);
const nf = new Intl.NumberFormat('en-US');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function h(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v == null || v === false) continue;
    if (k === 'class') node.className = v;
    else if (k === 'text') node.textContent = v;
    else if (k.startsWith('on')) node.addEventListener(k.slice(2), v);
    else node.setAttribute(k, v === true ? '' : v);
  }
  for (const c of children.flat()) if (c != null && c !== false) node.append(c);
  return node;
}

const ymd = (d) => d.toISOString().slice(0, 10);
const addDays = (d, n) => new Date(d.getTime() + n * 86400000);
const cleanText = (s) => String(s ?? '').replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim();

function safeUrl(u) {
  try {
    const x = new URL(u);
    return x.protocol === 'https:' || x.protocol === 'http:' ? x.href : null;
  } catch { return null; }
}

function fmtDate(iso) {
  if (!iso) return 'Date unknown';
  const d = new Date(iso + 'T00:00:00Z');
  return isNaN(d) ? iso : d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
}

/* ------------------------------------------------------------------ */
/* OpenAlex API layer: retries, rate-limit handling, caching           */
/* ------------------------------------------------------------------ */
class ApiError extends Error {
  constructor(kind, message, retryAfter) { super(message); this.kind = kind; this.retryAfter = retryAfter; }
}

const memCache = new Map();

function apiUrl(path, params) {
  const u = new URL(CONFIG.API + path);
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== '') u.searchParams.set(k, v);
  let key = CONFIG.API_KEY;
  try { key = key || localStorage.getItem('researchRadar.apiKey') || ''; } catch { /* storage unavailable */ }
  if (key) u.searchParams.set('api_key', key);
  return u.toString();
}

/** GET JSON with timeout, backoff on 429/5xx and an optional wait callback for the UI. */
async function fetchJSON(url, { onWait, ttl = 0 } = {}) {
  const hit = memCache.get(url);
  if (hit && Date.now() - hit.t < ttl) return hit.data;

  let lastErr;
  for (let attempt = 1; attempt <= CONFIG.MAX_ATTEMPTS; attempt++) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), CONFIG.REQUEST_TIMEOUT_MS);
    try {
      const res = await fetch(url, { signal: ctrl.signal, headers: { Accept: 'application/json' } });
      clearTimeout(timer);
      if (res.ok) {
        const data = await res.json();
        if (ttl) memCache.set(url, { t: Date.now(), data });
        return data;
      }
      let body = {};
      try { body = await res.json(); } catch { /* non-JSON error body */ }
      if (res.status === 429) {
        const wait = Math.ceil(Number(res.headers.get('Retry-After')) || Number(body.retryAfter) || 2);
        lastErr = new ApiError('rate', 'OpenAlex is temporarily rate-limiting requests.', wait);
        if (attempt < CONFIG.MAX_ATTEMPTS && wait <= CONFIG.MAX_WAIT_S) { await countdown(wait, onWait); continue; }
        throw lastErr;
      }
      if (res.status >= 500) {
        lastErr = new ApiError('server', `OpenAlex returned a server error (${res.status}).`);
        if (attempt < CONFIG.MAX_ATTEMPTS) { await sleep(1000 * attempt); continue; }
        throw lastErr;
      }
      throw new ApiError('client', body.message || `OpenAlex rejected the request (${res.status}).`);
    } catch (err) {
      clearTimeout(timer);
      if (err instanceof ApiError) {
        if (err.kind === 'client' || attempt >= CONFIG.MAX_ATTEMPTS) throw err;
        lastErr = err; continue;
      }
      lastErr = new ApiError('network', err.name === 'AbortError'
        ? 'OpenAlex took too long to respond.'
        : 'Could not reach OpenAlex. Check your internet connection.');
      if (attempt < CONFIG.MAX_ATTEMPTS) { await sleep(1000 * attempt); continue; }
      throw lastErr;
    }
  }
  throw lastErr;
}

async function countdown(seconds, onWait) {
  for (let s = seconds; s > 0; s--) { if (onWait) onWait(s); await sleep(1000); }
}

/* ------------------------------------------------------------------ */
/* Trending topics                                                     */
/* ------------------------------------------------------------------ */
const TREND_KEY = 'researchRadar.trending.v1';
const trendEls = { grid: $('#topic-grid'), status: $('#trend-status'), refresh: $('#trend-refresh'), baseline: $('#baseline-note') };

function trendPeriods() {
  const today = new Date();
  return {
    cur: { from: ymd(addDays(today, -364)), to: ymd(today) },
    prev: { from: ymd(addDays(today, -729)), to: ymd(addDays(today, -365)) },
  };
}

function worksFilter(base, period) {
  return [base, `type:${CONFIG.TYPES}`, `from_publication_date:${period.from}`, `to_publication_date:${period.to}`]
    .filter(Boolean).join(',');
}

/** Count works for one topic in both periods. Current period is grouped by field to find the main domain. */
async function measureTopic(topic, periods, onWait) {
  const [curRes, prevRes] = await Promise.all([
    fetchJSON(apiUrl('/works', { filter: worksFilter(topic.filter, periods.cur), group_by: 'primary_topic.field.id' }), { onWait }),
    fetchJSON(apiUrl('/works', { filter: worksFilter(topic.filter, periods.prev), per_page: 1, select: 'id' }), { onWait }),
  ]);
  const groups = (curRes.group_by || []).filter((g) => g.key !== 'unknown' && g.key_display_name);
  return {
    name: topic.name, query: topic.query, basis: topic.basis,
    current: curRes.meta.count, previous: prevRes.meta.count,
    domain: groups.length ? groups[0].key_display_name : null,
  };
}

async function measureBaseline(periods) {
  const [c, p] = await Promise.all([
    fetchJSON(apiUrl('/works', { filter: worksFilter('', periods.cur), per_page: 1, select: 'id' })),
    fetchJSON(apiUrl('/works', { filter: worksFilter('', periods.prev), per_page: 1, select: 'id' })),
  ]);
  return { current: c.meta.count, previous: p.meta.count };
}

function growthInfo(current, previous) {
  if (!previous) return { pct: null, level: 'flat', label: 'New' };
  const pct = ((current - previous) / previous) * 100;
  if (pct >= 10) return { pct, level: 'up', label: 'Trending' };
  if (pct <= -10) return { pct, level: 'down', label: 'Cooling' };
  return { pct, level: 'flat', label: 'Stable' };
}

const fmtPct = (p) => (p == null ? 'n/a' : `${p > 0 ? '+' : ''}${p.toFixed(1)}%`);
const arrow = (level) => (level === 'up' ? '▲' : level === 'down' ? '▼' : '■');

function skeletonTopicCard() {
  return h('article', { class: 'topic-card loading', 'aria-hidden': 'true' },
    h('div', { class: 'skel w60 tall' }), h('div', { class: 'skel w40' }),
    h('div', { class: 'skel w80 tall' }), h('div', { class: 'skel w60' }),
    h('div', { class: 'skel w100' }), h('div', { class: 'skel w100 tall' }));
}

function topicCard(t) {
  const g = growthInfo(t.current, t.previous);
  const max = Math.max(t.current, t.previous, 1);
  const bar = (label, value, cls) => h('div', { class: 'bar-row' },
    h('span', { text: label }),
    h('div', { class: 'bar-track', title: `${nf.format(value)} publications` },
      h('div', { class: `bar-fill ${cls}`, style: `width:${Math.max((value / max) * 100, 2)}%` })));

  return h('article', { class: 'topic-card' },
    h('div', { class: 'topic-top' },
      h('div', {},
        h('h3', { class: 'topic-name', text: t.name }),
        h('p', { class: 'topic-domain', text: t.domain ? `Domain: ${t.domain}` : 'Domain: not available' })),
      h('span', { class: `badge ${g.level}`, text: `${arrow(g.level)} ${g.label}` })),
    h('p', { class: 'topic-count' }, nf.format(t.current), h('small', { text: 'publications, last 12 months' })),
    h('p', { class: `growth ${g.level}` }, fmtPct(g.pct), ' ', h('small', { text: `vs ${nf.format(t.previous)} the year before` })),
    h('div', { class: 'compare' }, bar('Previous', t.previous, ''), bar('Latest', t.current, 'now')),
    h('p', { class: 'method-hint', text: `Based on: ${t.basis}` }),
    h('button', { class: 'btn btn-ghost btn-small', type: 'button', onclick: () => startSearch({ q: t.query }) }, `Explore ${t.name} papers`));
}

function failedTopicCard(topic, err) {
  return h('article', { class: 'topic-card' },
    h('h3', { class: 'topic-name', text: topic.name }),
    h('p', { class: 'card-error', text: err.message }),
    h('button', { class: 'btn btn-ghost btn-small', type: 'button', onclick: () => loadTrending({ force: true }) }, 'Retry'));
}

function renderTrending(data, existing = new Map()) {
  const ok = data.topics.filter((t) => !t.error).sort((a, b) => {
    const ga = growthInfo(a.current, a.previous).pct ?? -Infinity;
    const gb = growthInfo(b.current, b.previous).pct ?? -Infinity;
    return gb - ga;
  });
  // Reuse already-rendered cards when we have them (live load); build them when rendering from cache.
  const cards = ok.map((t) => existing.get(t) || topicCard(t));
  data.topics.filter((t) => t.error).forEach((t) => cards.push(existing.get(t) || failedTopicCard(t, { message: t.error })));
  trendEls.grid.replaceChildren(...cards);
  trendEls.grid.setAttribute('aria-busy', 'false');

  if (data.baseline) {
    const g = growthInfo(data.baseline.current, data.baseline.previous);
    trendEls.baseline.textContent = `For context, the total number of works in OpenAlex changed by ${fmtPct(g.pct)} over the same two periods, so topics growing faster than that are gaining share.`;
  }
  const when = new Date(data.fetchedAt).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' });
  const failed = data.topics.filter((t) => t.error).length;
  trendEls.status.textContent = `Periods compared: ${data.periods.prev.from} to ${data.periods.prev.to} vs ${data.periods.cur.from} to ${data.periods.cur.to}. Data fetched ${when}${data.fromCache ? ' (cached for 6 hours)' : ''}.` +
    (failed ? ` ${failed} topic${failed > 1 ? 's' : ''} could not be loaded.` : '');
}

function readTrendCache() {
  try {
    const c = JSON.parse(localStorage.getItem(TREND_KEY));
    const complete = c && c.topics && c.topics.every((t) => !t.error);
    if (complete && Date.now() - c.fetchedAt < CONFIG.TREND_TTL_MS && c.periods.cur.to === ymd(new Date())) return c;
  } catch { /* corrupt or unavailable storage */ }
  return null;
}

let trendRun = 0;
async function loadTrending({ force = false } = {}) {
  const run = ++trendRun;
  if (!force) {
    const cached = readTrendCache();
    if (cached) { renderTrending({ ...cached, fromCache: true }); return; }
  }
  const slots = TRENDING_TOPICS.map(skeletonTopicCard);
  trendEls.grid.setAttribute('aria-busy', 'true');
  trendEls.grid.replaceChildren(...slots);
  trendEls.status.textContent = 'Loading live publication counts from OpenAlex…';
  trendEls.refresh.disabled = true;

  const periods = trendPeriods();
  const queue = TRENDING_TOPICS.map((topic, i) => ({ topic, i }));
  const topics = [];
  const nodes = new Map(); // result -> rendered card, so the final sort only moves existing nodes
  const onWait = (s) => { if (run === trendRun) trendEls.status.textContent = `OpenAlex is busy, retrying in ${s}s…`; };

  // Three workers keep us well under the 10 requests/second anonymous limit; each card appears as soon as it is ready.
  const worker = async () => {
    while (queue.length) {
      const { topic, i } = queue.shift();
      let result;
      try { result = await measureTopic(topic, periods, onWait); }
      catch (err) { result = { name: topic.name, error: err.message }; }
      topics.push(result);
      if (run === trendRun) {
        const node = result.error ? failedTopicCard(topic, { message: result.error }) : topicCard(result);
        nodes.set(result, node);
        slots[i].replaceWith(node);
      }
    }
  };
  let baseline = null;
  await Promise.all([worker(), worker(), worker(),
    measureBaseline(periods).then((b) => { baseline = b; }).catch(() => { baseline = null; })]);
  if (run !== trendRun) return;
  trendEls.refresh.disabled = false;

  const data = { fetchedAt: Date.now(), periods, topics, baseline };
  if (topics.every((t) => t.error)) {
    trendEls.grid.setAttribute('aria-busy', 'false');
    trendEls.grid.replaceChildren(noticeBox({
      error: true, title: 'Trending data is unavailable right now',
      text: 'We could not reach OpenAlex to count recent publications, so no trends are shown rather than showing made-up numbers.',
      action: 'Try again', onAction: () => loadTrending({ force: true }),
    }));
    trendEls.status.textContent = topics[0].error;
    return;
  }
  if (topics.every((t) => !t.error)) {
    try { localStorage.setItem(TREND_KEY, JSON.stringify(data)); } catch { /* storage full/disabled */ }
  }
  renderTrending(data, nodes); // re-sorts by growth
}

/* ------------------------------------------------------------------ */
/* Search + filters + results                                          */
/* ------------------------------------------------------------------ */
const els = {
  form: $('#search-form'), input: $('#search-input'),
  domain: $('#f-domain'), from: $('#f-from'), to: $('#f-to'), sort: $('#f-sort'), reset: $('#f-reset'),
  status: $('#results-status'), results: $('#results'), more: $('#load-more'), sub: $('#explore-sub'),
};

let feedStarted = false; // the default feed loads when Explore nears the viewport, or immediately once the user searches
const state = { q: '', field: '', from: '', to: '', sort: 'relevance', page: 1, total: 0, loaded: 0 };
let searchRun = 0;

function populateFilters() {
  FIELDS.slice().sort((a, b) => a[1].localeCompare(b[1])).forEach(([id, name]) =>
    els.domain.append(h('option', { value: String(id), text: name })));
  const thisYear = new Date().getFullYear();
  for (let y = thisYear; y >= 1990; y--) {
    els.from.append(h('option', { value: String(y), text: String(y) }));
    els.to.append(h('option', { value: String(y), text: String(y) }));
  }
}

function worksQuery(page) {
  const today = ymd(new Date());
  const filters = [`type:${CONFIG.TYPES}`];
  // Never return future-dated records (OpenAlex contains some), so "newest" really is the latest.
  const toDate = state.to ? (`${state.to}-12-31` < today ? `${state.to}-12-31` : today) : today;
  filters.push(`to_publication_date:${toDate}`);
  if (state.from) filters.push(`from_publication_date:${state.from}-01-01`);
  if (state.field) filters.push(`primary_topic.field.id:${state.field}`);
  if (!state.q) filters.push('has_abstract:true'); // browsing mode: show papers with abstracts

  const sortMap = {
    newest: 'publication_date:desc',
    citations: 'cited_by_count:desc',
    relevance: state.q ? 'relevance_score:desc' : 'publication_date:desc',
  };
  return apiUrl('/works', {
    search: state.q || undefined,
    filter: filters.join(','),
    sort: sortMap[state.sort],
    per_page: CONFIG.PAGE_SIZE,
    page,
    select: 'id,doi,display_name,publication_date,cited_by_count,authorships,abstract_inverted_index,primary_location,primary_topic',
  });
}

function rebuildAbstract(index) {
  if (!index || typeof index !== 'object') return '';
  const words = [];
  for (const [word, positions] of Object.entries(index)) for (const p of positions) words[p] = word;
  return cleanText(words.join(' '));
}

function noticeBox({ title, text, action, onAction, error = false }) {
  return h('div', { class: `notice${error ? ' error' : ''}`, role: error ? 'alert' : null },
    h('h3', { text: title }), h('p', { text }),
    action ? h('button', { class: 'btn btn-primary', type: 'button', onclick: onAction }, action) : null);
}

function skeletonResult() {
  return h('article', { class: 'result-card loading', 'aria-hidden': 'true' },
    h('div', { class: 'skel w80 tall' }), h('div', { class: 'skel w40' }),
    h('div', { class: 'skel w100' }), h('div', { class: 'skel w100' }), h('div', { class: 'skel w60' }));
}

function resultCard(w) {
  const title = cleanText(w.display_name) || 'Untitled work';
  const loc = w.primary_location || {};
  const doiUrl = safeUrl(w.doi);
  const link = doiUrl || safeUrl(loc.landing_page_url) || safeUrl(w.id);
  const doiText = w.doi ? w.doi.replace(/^https?:\/\/(dx\.)?doi\.org\//i, '') : '';

  const names = (w.authorships || []).map((a) => cleanText(a.author && a.author.display_name)).filter(Boolean);
  const authors = names.length
    ? names.slice(0, 4).join(', ') + (names.length > 4 ? ` and ${names.length - 4} more` : '')
    : 'Authors not listed';

  const abstract = rebuildAbstract(w.abstract_inverted_index);
  const LIMIT = 280;
  const abs = h('p', { class: `result-abstract${abstract ? '' : ' none'}`, text: abstract ? (abstract.length > LIMIT ? abstract.slice(0, LIMIT).trimEnd() + '…' : abstract) : 'No abstract is available for this work.' });
  let toggle = null;
  if (abstract.length > LIMIT) {
    let open = false;
    toggle = h('button', { class: 'link-btn', type: 'button', 'aria-expanded': 'false', onclick: () => {
      open = !open;
      abs.textContent = open ? abstract : abstract.slice(0, LIMIT).trimEnd() + '…';
      toggle.textContent = open ? 'Show less' : 'Read full abstract';
      toggle.setAttribute('aria-expanded', String(open));
    } }, 'Read full abstract');
  }

  const topic = w.primary_topic;
  const tags = h('div', { class: 'tags' },
    topic && topic.field && topic.field.display_name ? h('span', { class: 'tag', text: topic.field.display_name }) : null,
    topic && topic.display_name ? h('span', { class: 'tag', text: topic.display_name }) : null,
    h('span', { class: 'tag cite', text: `${nf.format(w.cited_by_count ?? 0)} citation${w.cited_by_count === 1 ? '' : 's'}` }));

  const source = loc.source && loc.source.display_name ? cleanText(loc.source.display_name) : null;

  return h('article', { class: 'result-card' },
    h('h3', { class: 'result-title' }, link ? h('a', { href: link, target: '_blank', rel: 'noopener noreferrer', text: title }) : title),
    h('p', { class: 'result-authors', text: authors }),
    h('div', { class: 'result-meta' },
      h('span', { text: fmtDate(w.publication_date) }),
      source ? h('span', { text: source }) : null),
    tags, abs, toggle,
    h('div', { class: 'result-actions' },
      link ? h('a', { class: 'btn btn-ghost btn-small', href: link, target: '_blank', rel: 'noopener noreferrer' }, 'View publication ↗') : null,
      doiText ? h('span', { class: 'doi', text: `DOI: ${doiText}` }) : h('span', { class: 'doi', text: 'DOI not available' })));
}

function describeSearch() {
  const parts = [];
  if (state.q) parts.push(`“${state.q}”`);
  if (state.field) parts.push(els.domain.selectedOptions[0].textContent);
  if (state.from || state.to) parts.push(`${state.from || 'earliest'}–${state.to || 'now'}`);
  return parts;
}

async function runSearch({ append = false } = {}) {
  const run = ++searchRun;
  if (!append) { state.page = 1; state.loaded = 0; }
  const page = append ? state.page + 1 : 1;

  els.more.hidden = true;
  els.results.setAttribute('aria-busy', 'true');
  if (!append) els.results.replaceChildren(...Array.from({ length: 4 }, skeletonResult));
  els.status.textContent = state.q ? `Searching OpenAlex for “${state.q}”…` : 'Loading publications from OpenAlex…';
  if (append) { els.more.hidden = false; els.more.disabled = true; els.more.textContent = 'Loading…'; }

  const onWait = (s) => { if (run === searchRun) els.status.textContent = `OpenAlex is busy right now. Retrying automatically in ${s}s…`; };

  try {
    const data = await fetchJSON(worksQuery(page), { onWait, ttl: CONFIG.SEARCH_TTL_MS });
    if (run !== searchRun) return;
    state.page = page;
    state.total = data.meta.count;
    const works = data.results || [];
    if (!append) els.results.replaceChildren();
    // Append in small chunks so rendering never blocks the main thread for long.
    for (let i = 0; i < works.length; i += 2) {
      if (run !== searchRun) return;
      works.slice(i, i + 2).forEach((w) => els.results.append(resultCard(w)));
      if (i + 2 < works.length) await sleep(0);
    }
    state.loaded += works.length;

    if (!state.loaded) {
      els.results.replaceChildren(noticeBox({
        title: 'No matching research found',
        text: 'Try different keywords, widen the year range, or reset the filters.',
        action: 'Reset filters', onAction: resetFilters,
      }));
      els.status.textContent = 'No results.';
    } else {
      const ctx = describeSearch();
      els.status.textContent = `Showing ${nf.format(state.loaded)} of ${nf.format(state.total)} works` +
        (ctx.length ? ` for ${ctx.join(' · ')}` : ' (latest publications)') + ` · ${!state.q && state.sort === 'relevance' ? 'newest first' : els.sort.selectedOptions[0].textContent.toLowerCase()}`;
    }
    const canMore = state.loaded < state.total && state.loaded < 10000 && works.length === CONFIG.PAGE_SIZE;
    els.more.hidden = !canMore;
    els.more.disabled = false; els.more.textContent = 'Load more results';
  } catch (err) {
    if (run !== searchRun) return;
    els.more.disabled = false; els.more.textContent = 'Load more results';
    const rate = err.kind === 'rate';
    const box = noticeBox({
      error: true,
      title: rate ? 'OpenAlex is busy' : 'Could not load results',
      text: rate
        ? 'The free OpenAlex search is temporarily rate-limited for anonymous visitors. Please retry in a moment.'
        : err.message,
      action: 'Retry', onAction: () => runSearch({ append }),
    });
    if (append) { els.more.hidden = false; els.status.textContent = err.message; }
    else { els.results.replaceChildren(box); els.status.textContent = err.message; }
  } finally {
    if (run === searchRun) els.results.setAttribute('aria-busy', 'false');
  }
}

function syncControls() {
  els.input.value = state.q;
  els.domain.value = state.field; els.from.value = state.from; els.to.value = state.to; els.sort.value = state.sort;
  const ctx = describeSearch();
  els.sub.textContent = ctx.length ? `Research matching ${ctx.join(' · ')}.` : 'Latest publications across all fields. Search above or pick a trending topic to narrow down.';
}

/** Smooth scroll that re-measures its target every frame, so content loading above the target cannot make us land off-target. */
function scrollToSection(el) {
  const offset = 76; // sticky header height + breathing room
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) { window.scrollTo(0, el.getBoundingClientRect().top + scrollY - offset); return; }
  const startedAt = performance.now();
  const step = () => {
    const dist = el.getBoundingClientRect().top - offset;
    const maxY = document.documentElement.scrollHeight - innerHeight;
    const atEnd = dist > 0 && scrollY >= maxY - 1;
    if (Math.abs(dist) <= 2 || atEnd || performance.now() - startedAt > 2500) { window.scrollBy(0, atEnd ? 0 : dist); return; }
    window.scrollBy(0, Math.sign(dist) * Math.max(Math.min(Math.abs(dist), 14), Math.abs(dist) * 0.16));
    requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

/** Start a search from the hero form, a chip or a trending card, then bring results into view. */
function startSearch(patch) {
  feedStarted = true;
  Object.assign(state, patch);
  syncControls();
  runSearch();
  scrollToSection($('#explore'));
}

function resetFilters() {
  Object.assign(state, { field: '', from: '', to: '', sort: 'relevance' });
  syncControls();
  runSearch();
}

function onFilterChange() {
  state.field = els.domain.value; state.from = els.from.value; state.to = els.to.value; state.sort = els.sort.value;
  if (state.from && state.to && state.from > state.to) {
    // Keep the range valid: the control the user just changed wins.
    if (document.activeElement === els.from) state.to = state.from; else state.from = state.to;
  }
  syncControls();
  runSearch();
}

/* ------------------------------------------------------------------ */
/* Navigation + page wiring                                            */
/* ------------------------------------------------------------------ */
function initNav() {
  const toggle = $('#nav-toggle'), nav = $('#site-nav');
  const close = () => { nav.classList.remove('open'); toggle.setAttribute('aria-expanded', 'false'); };
  toggle.addEventListener('click', () => {
    const open = nav.classList.toggle('open');
    toggle.setAttribute('aria-expanded', String(open));
  });
  nav.addEventListener('click', (e) => { if (e.target.closest('a')) close(); });
  document.querySelectorAll('a[href^="#"]').forEach((a) => a.addEventListener('click', (e) => {
    const target = document.getElementById(a.getAttribute('href').slice(1));
    if (!target) return;
    e.preventDefault();
    history.replaceState(null, '', a.getAttribute('href'));
    scrollToSection(target);
  }));
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') close(); });

  const links = [...nav.querySelectorAll('a[data-spy]')];
  const sections = links.map((a) => document.getElementById(a.dataset.spy));
  let ticking = false;
  const spy = () => {
    ticking = false;
    const y = window.scrollY + 120;
    // Page order differs from nav order, so pick the section nearest above the viewport top.
    let current = sections[0];
    sections.forEach((s) => { if (s && s.offsetTop <= y && s.offsetTop >= current.offsetTop) current = s; });
    if (window.innerHeight + window.scrollY >= document.body.scrollHeight - 4) current = sections[sections.length - 1];
    links.forEach((a) => {
      const on = a.dataset.spy === current.id;
      a.classList.toggle('active', on);
      if (on) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current');
    });
  };
  window.addEventListener('scroll', () => { if (!ticking) { ticking = true; requestAnimationFrame(spy); } }, { passive: true });
  spy();
}

function init() {
  $('#year').textContent = new Date().getFullYear();
  populateFilters();
  initNav();

  els.form.addEventListener('submit', (e) => {
    e.preventDefault();
    startSearch({ q: els.input.value.trim().replace(/\s+/g, ' ') });
  });
  document.querySelectorAll('.chip').forEach((chip) => chip.addEventListener('click', () => {
    if (chip.dataset.field) startSearch({ q: '', field: chip.dataset.field });
    else startSearch({ q: chip.dataset.query });
  }));
  [els.domain, els.from, els.to, els.sort].forEach((c) => c.addEventListener('change', onFilterChange));
  els.reset.addEventListener('click', resetFilters);
  els.more.addEventListener('click', () => runSearch({ append: true }));
  trendEls.refresh.addEventListener('click', () => loadTrending({ force: true }));

  loadTrending();

  // Default view (latest publications) loads once the Explore section is about to be seen, which keeps the
  // first paint light. Searching starts it immediately.
  els.results.replaceChildren(...Array.from({ length: 3 }, skeletonResult));
  const loadFeed = () => { if (!feedStarted) { feedStarted = true; runSearch(); } };
  if ('IntersectionObserver' in window) {
    const io = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting)) { io.disconnect(); loadFeed(); }
    }, { rootMargin: '300px 0px' });
    io.observe($('#explore'));
  } else loadFeed();
}

document.addEventListener('DOMContentLoaded', init);
