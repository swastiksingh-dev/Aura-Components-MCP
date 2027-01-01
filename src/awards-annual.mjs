// Module: awards-annual — parser/mapper for Awwwards' official read-only
// Annual Awards JSON API (/api/annual/categories and /nominees/sites/<id>).
// Used as an honest fallback when the HTML listing crawl is blocked (403/429).
import { awardErr, awardNormalizeSlug, awardSiteUrl } from './awards-core.mjs';

const bound = (value, max) => (typeof value === 'string' ? value.trim().slice(0, max) : '');
const httpUrl = (value, max) => {
  if (typeof value !== 'string') return null;
  const raw = value.trim();
  if (!raw || raw.length > max) return null;
  try {
    const parsed = new URL(raw);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:' ? parsed.toString() : null;
  } catch {
    return null;
  }
};

export function awardParseAnnualCategories(json) {
  const rows = json && Array.isArray(json.data) ? json.data : [];
  const categories = [];
  for (const row of rows.slice(0, 50)) {
    const attrs = row && row.attributes;
    if (!attrs || typeof attrs !== 'object') continue;
    if (attrs._type && attrs._type !== 'site') continue;
    let slug;
    try { slug = awardNormalizeSlug(attrs.slug); } catch { continue; }
    const nominees = Array.isArray(attrs.nominees)
      ? attrs.nominees.filter((id) => typeof id === 'string' && id.length > 0 && id.length <= 80).slice(0, 200)
      : [];
    categories.push({
      id: bound(attrs._id ?? row.id, 120),
      name: bound(attrs.name, 120) || slug,
      slug,
      nominees,
    });
  }
  return { categories, diagnostics: { total: rows.length, siteCategories: categories.length } };
}

export function awardAnnualNomineePath(id) {
  return '/api/annual/nominees/sites/' + encodeURIComponent(String(id));
}

export function awardIsBlockedError(e) {
  return !!(e && (e.blocked === true || e.status === 403 || e.status === 429 || /HTTP 403|blocking requests/i.test(String(e.message || ''))));
}

export async function awardFetchAnnualSites(client, { categorySlugs = null, now = Date.now, budget = null, doneIds = [] } = {}) {
  if (!client || typeof client.getAwardJson !== 'function') throw awardErr('BAD_ARGS', 'official annual API client is not available');
  const catsRes = await client.getAwardJson('/api/annual/categories');
  const parsedCats = awardParseAnnualCategories(catsRes.json);
  let categories = parsedCats.categories;
  if (Array.isArray(categorySlugs) && categorySlugs.length) categories = categories.filter((c) => categorySlugs.includes(c.slug));
  if (!categories.length) throw awardErr('UPSTREAM_ERROR', 'official annual API returned no site categories');
  const tasks = [];
  const seenIds = new Set();
  for (const cat of categories) {
    for (const id of cat.nominees) {
      if (seenIds.has(id)) continue;
      seenIds.add(id);
      tasks.push({ id, cat });
    }
  }
  const doneSet = new Set(doneIds.map(String));
  const pending = tasks.filter((task) => !doneSet.has(task.id));
  const limit = Number.isFinite(Number(budget)) && Number(budget) > 0 ? Math.floor(Number(budget)) : pending.length;
  const selected = pending.slice(0, limit);
  const sites = [];
  const details = [];
  const bySlug = new Map();
  const errors = [];
  const retrievedAt = new Date(now()).toISOString();
  for (const { id, cat } of selected) {
    try {
      const got = await client.getAwardJson(awardAnnualNomineePath(id));
      const parsed = awardParseAnnualSite(got.json, { categoryName: cat.name, categorySlug: cat.slug, retrievedAt });
      if (!parsed) { errors.push({ id, error: 'malformed nominee payload' }); continue; }
      if (bySlug.has(parsed.site.slug)) {
        const existing = bySlug.get(parsed.site.slug);
        if (cat.name && !existing.site.awards.includes(cat.name)) existing.site.awards.push(cat.name);
        if (cat.slug && !existing.site.tags.includes(cat.slug)) existing.site.tags.push(cat.slug);
        if (cat.name && !existing.detail.detail.awards.some((a) => a.title === cat.name)) existing.detail.detail.awards.push({ title: cat.name, date: parsed.site.createdAt ? new Date(parsed.site.createdAt).toISOString().slice(0, 10) : null });
        continue;
      }
      const entry = { site: { ...parsed.site }, detail: { slug: parsed.site.slug, detail: parsed.detail, sourceUrl: parsed.site.sourceUrl, capturedAt: retrievedAt } };
      bySlug.set(parsed.site.slug, entry);
      sites.push(entry.site);
      details.push(entry.detail);
    } catch (e) {
      if (awardIsBlockedError(e)) throw e;
      if (e && e.code === 'NOT_FOUND') { errors.push({ id, error: 'not found' }); continue; }
      throw e;
    }
  }
  const fetchedIds = selected.map((task) => task.id);
  const remainingIds = pending.slice(selected.length).map((task) => task.id);
  return { categories, sites, details, errors, retrievedAt, fetchedIds, doneIds: [...new Set([...doneSet, ...fetchedIds])], remainingIds, complete: remainingIds.length === 0, budget };
}

export function awardUpsertAnnualDetails(core, details, parserVersion, opts) {
  return core.upsertDetails(details.map((rec) => ({ ...rec, parserVersion })), opts);
}

export async function awardSyncAnnual({ client, core, readJson, writeAtomic, emptyMeta, now, parserVersion, fallbackFrom = 'blocked', maxPages = 5 }) {
  const startedAt = now();
  const startedAtIso = new Date(startedAt).toISOString();
  const initialMeta = readJson('meta.json', emptyMeta());
  const active = initialMeta.annualSync && initialMeta.annualSync.complete === false ? initialMeta.annualSync : null;
  const budget = Math.max(1, Math.min(Number(maxPages) || 5, 20));
  const got = await awardFetchAnnualSites(client, { now, budget, doneIds: active ? active.done || [] : [] });
  const upserted = got.sites.length ? core.upsertSites(got.sites) : { added: 0, updated: 0, total: 0 };
  const detailsStored = awardUpsertAnnualDetails(core, got.details, parserVersion, { lock: false }).stored;
  const finishedAt = new Date(now()).toISOString();
  // Re-read meta after the network wait so concurrent watches/baselines are preserved.
  const meta = readJson('meta.json', emptyMeta());
  const sitesIndexedTotal = (active ? Number(active.sitesIndexed) || 0 : 0) + got.sites.length;
  const totalNominees = got.doneIds.length + got.remainingIds.length;
  meta.annualSync = { done: got.doneIds, complete: got.complete, updatedAt: finishedAt, sitesIndexed: sitesIndexedTotal };
  meta.provenance = { source: 'official-annual-api', endpoint: '/api/annual/categories', fetchedAt: finishedAt, categories: got.categories.length, sites: got.sites.length, sitesIndexedTotal, skipped: got.errors.length, partial: !got.complete, remaining: got.remainingIds.length };
  meta.updatedAt = finishedAt;
  if (got.complete) {
    meta.indexStatus = { startedAt: startedAtIso, finishedAt, pagesDone: totalNominees, pagesTotal: totalNominees, sitesIndexed: sitesIndexedTotal, source: 'official-annual-api', fallbackFrom };
    meta.progress = [];
    meta.crawl = { planId: 'annual-' + startedAt, cycle: ((meta.crawl && meta.crawl.cycle) || 0) + 1, tags: got.categories.map((c) => c.slug), done: got.categories.map((c) => c.slug), sitesIndexed: sitesIndexedTotal, startedAt: startedAtIso, finishedAt, source: 'official-annual-api' };
  }
  writeAtomic('meta.json', meta);
  return {
    pagesDone: got.fetchedIds.length, pagesTotal: totalNominees, sitesIndexed: got.sites.length, sitesIndexedTotal,
    skipped: got.errors.length, completedPages: got.doneIds.length, complete: got.complete, continued: !!active,
    pending: got.remainingIds.length, source: 'official-annual-api', fallbackFrom,
    ...(got.complete ? { crawl: { planId: meta.crawl.planId, cycle: meta.crawl.cycle, pagesTotal: totalNominees, pagesDone: totalNominees, complete: true, startedAt: startedAtIso, finishedAt, source: 'official-annual-api' } } : {}),
    provenance: meta.provenance, detailsStored, upserted,
    note: got.complete
      ? 'Awwwards HTML listing was blocked; refreshed from the official public annual API (' + got.sites.length + ' site nominees in this batch, ' + got.errors.length + ' skipped).'
      : 'Awwwards HTML listing was blocked; annual API sync is partial (' + got.fetchedIds.length + ' fetched, ' + got.remainingIds.length + ' pending) — call resume within the bounded budget.',
  };
}

export async function awardAnnualNewWinners({ client, core, readJson, writeAtomic, emptyMeta, now, parserVersion, award, fallbackFrom = 'blocked', maxNominees = 40 }) {
  const categorySlug = 'site-of-the-year';
  const got = await awardFetchAnnualSites(client, { categorySlugs: [categorySlug], now, budget: Math.max(1, Math.min(Number(maxNominees) || 40, 60)) });
  if (!got.sites.length) throw awardErr('UPSTREAM_ERROR', 'official annual API returned no site nominees for ' + categorySlug);
  const parsed = got.sites;
  const meta = readJson('meta.json', emptyMeta());
  const key = 'baseline_annual_' + categorySlug;
  const prev = meta.baselines && meta.baselines[key];
  const day = new Date(now()).toISOString().slice(0, 10);
  const parserStamp = { parserVersion, verdict: got.complete ? 'ok' : 'partial', blobs: parsed.length, malformed: got.errors.length, source: 'official-annual-api', category: categorySlug };
  awardUpsertAnnualDetails(core, got.details, parserVersion, { lock: false });
  core.upsertSites(parsed);
  let annualNewNominees = [];
  let seeded = false;
  if (got.complete) {
    const slugs = parsed.map((s) => s.slug);
    if (!prev) {
      meta.baselines = { ...(meta.baselines || {}), [key]: { slugs, at: new Date(now()).toISOString() } };
      seeded = true;
    } else {
      const seen = new Set(prev.slugs || []);
      annualNewNominees = parsed.filter((s) => !seen.has(s.slug));
      meta.baselines[key] = { slugs, at: new Date(now()).toISOString() };
    }
    writeAtomic('meta.json', meta);
  }
  return {
    day, seeded, newWinners: [], annualNewNominees, totalInListing: parsed.length,
    parser: parserStamp, source: 'official-annual-api', fallbackFrom, degraded: true, partial: !got.complete,
    scope: 'annual-' + categorySlug, baselinePreserved: true,
    ...(got.remainingIds.length ? { pending: got.remainingIds.length, note_complete: false, limit_note: 'annual category exceeded the bounded fallback budget; baseline not rotated' } : {}),
    note: 'Awwwards listing was blocked; annual API fallback is scoped to ' + categorySlug + ' nominees, keeps the HTML award baseline intact, and does not report them as new winners.',
  };
}

export function awardParseAnnualSite(json, { categoryName = null, categorySlug = null, retrievedAt = null } = {}) {
  const attrs = json && json.data && json.data.attributes;
  if (!attrs || typeof attrs !== 'object') return null;
  if (typeof attrs.slug !== 'string' || !attrs.slug.trim()) return null;
  let slug;
  try { slug = awardNormalizeSlug(attrs.slug); } catch { return null; }
  const title = bound(attrs.name, 200) || slug;
  const description = bound(attrs.description, 2000) || null;
  const liveUrl = httpUrl(attrs.url, 500);
  const thumbnailUrl = httpUrl(attrs.thumbnail, 500) || (Array.isArray(attrs.images) ? httpUrl(attrs.images[0], 500) : null);
  const studio = bound(attrs.designBy, 120) || null;
  const score = typeof attrs.score === 'number' && Number.isFinite(attrs.score) ? attrs.score : null;
  const date = typeof attrs.date === 'string' ? attrs.date.slice(0, 40) : null;
  const sourceUrl = awardSiteUrl(slug);
  let tag = null;
  try { tag = categorySlug ? awardNormalizeSlug(categorySlug).slice(0, 40) : null; } catch { tag = null; }
  const site = {
    slug,
    title,
    createdAt: Date.parse(attrs.date) || 0,
    tags: tag ? [tag] : [],
    thumbnailPath: '',
    ...(thumbnailUrl ? { thumbnailUrl } : {}),
    liveUrl,
    detailPath: '/sites/' + slug,
    awards: categoryName ? [categoryName] : [],
    studio,
    source: 'awwwards',
    sourceUrl,
    ...(score !== null ? { score } : {}),
  };
  const detail = {
    slug,
    title,
    description,
    palette: [],
    technologies: [],
    elements: [],
    awards: categoryName ? [{ title: categoryName, date }] : [],
    nominee: true,
    score,
    ogImage: thumbnailUrl,
    liveUrl,
    source: 'awwwards',
    sourceUrl,
    retrievedAt: retrievedAt || new Date().toISOString(),
  };
  return { site, detail };
}
