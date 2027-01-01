// Module: awards-index — persistent local award-reference store.
// File-based JSON (no sqlite dep): atomic writes, versioned schema,
// corrupt recovery, stale-lock single-writer, resume checkpoints, bounded
// growth, winner baselines, watches, motion records. No auto-crawl on boot.
import { awardErr, awardNormalizeSlug, awardWatchTargetSlug, awardParseCategories, awardParseListingEx, AWARD_PARSER_VERSION, AWARD_FILTERS } from './awards.mjs';
import { awardIsBlockedError, awardSyncAnnual, awardAnnualNewWinners } from './awards-annual.mjs';

export const AWARD_INDEX_VERSION = 1;
export const AWARD_INDEX_STALE_MS = 7 * 24 * 60 * 60 * 1000;
export const AWARD_LOCK_STALE_MS = 30 * 60 * 1000;
export const AWARD_MAX_SITES = 5000;
export const AWARD_MAX_ELEMENTS = 5000;
export const AWARD_MAX_MOTION = 200;
export const AWARD_MAX_DETAILS = 5000;
export const AWARD_LIST_LIMIT = 200;
export const AWARD_MOTION_LIMIT_MAX = 25;
export const AWARD_MOTION_LIMIT_DEFAULT = 5;
const AWARD_WATCH_MAX = 50;
const AWARD_FILES = ["sites.json", "elements.json", "taxonomy.json", "motion.json", "details.json", "meta.json"];

function awardListLimit(limit, fallback = 50) {
  const n = Number(limit);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(1, Math.min(Math.floor(n), AWARD_LIST_LIMIT));
}
function awardMotionLimit(limit, fallback = AWARD_MOTION_LIMIT_DEFAULT) {
  const n = Number(limit);
  if (!Number.isFinite(n) || n === 0) return fallback;
  return Math.max(1, Math.min(Math.floor(n), AWARD_MOTION_LIMIT_MAX));
}
function awardCleanTaxonomy(tax) {
  const colors = Array.isArray(tax && tax.colors) ? [...new Set(tax.colors.map(String))].slice(0, 100) : [];
  const filters = Array.isArray(tax && tax.filters) ? [...new Set(tax.filters.map(String))].slice(0, 400) : [];
  return { colors, filters };
}
function awardFilterMotion(items, { library, easing, scrollModel } = {}) {
  let found = items || [];
  if (library) found = found.filter((m) => JSON.stringify(m).toLowerCase().includes(String(library).toLowerCase()));
  if (easing) found = found.filter((m) => JSON.stringify(m.easingVocab || m.easings || []).toLowerCase().includes(String(easing).toLowerCase()));
  if (scrollModel) found = found.filter((m) => String((m.stack && m.stack.scrollModel) || m.scrollModel || "").toLowerCase() === String(scrollModel).toLowerCase());
  return found;
}
function awardSearchMotionRows(stored, filters, limit) {
  const items = awardFilterMotion(stored, filters);
  return { total: items.length, items: items.slice(0, awardMotionLimit(limit)), empty: (stored || []).length === 0 };
}
function awardEmptySites(now) { return { version: AWARD_INDEX_VERSION, updatedAt: new Date(now()).toISOString(), items: [] }; }
function awardEmptyElements(now) { return { version: AWARD_INDEX_VERSION, updatedAt: new Date(now()).toISOString(), items: [] }; }
function awardEmptyTax(now) { return { version: AWARD_INDEX_VERSION, updatedAt: new Date(now()).toISOString(), colors: [], filters: [] }; }
function awardEmptyMotion(now) { return { version: AWARD_INDEX_VERSION, updatedAt: new Date(now()).toISOString(), items: [] }; }
function awardEmptyDetails(now) { return { version: AWARD_INDEX_VERSION, updatedAt: new Date(now()).toISOString(), items: [] }; }
function awardEmptyMeta(now) { return { version: AWARD_INDEX_VERSION, updatedAt: new Date(now()).toISOString(), indexStatus: null, progress: [], baselines: {}, watches: [], crawl: null }; }
export function awardBoundDetail(detail) {
  const picked = awardPickDetail(detail);
  return picked || null;
}
function awardPickDetail(detail) {
  if (!detail || typeof detail !== "object") return null;
  const text = (v, max) => (typeof v === "string" ? v.slice(0, max) : null);
  const list = (v, max, pick) => (Array.isArray(v) ? v.slice(0, max).map(pick).filter(Boolean) : []);
  const picked = {
    slug: text(detail.slug, 120),
    title: text(detail.title, 200),
    description: text(detail.description, 2000),
    palette: list(detail.palette, 24, (x) => (typeof x === "string" ? x.slice(0, 16) : null)),
    technologies: list(detail.technologies, 24, (x) => (typeof x === "string" ? x.slice(0, 80) : null)),
    elements: list(detail.elements, 40, (x) => (typeof x === "string" ? x.slice(0, 120) : null)),
    awards: Array.isArray(detail.awards) ? detail.awards.slice(0, 20).map((a) => ({ title: text(a && a.title, 80), date: text(a && a.date, 40) })).filter((a) => a.title) : [],
    nominee: detail.nominee === true,
    score: typeof detail.score === "number" && Number.isFinite(detail.score) ? detail.score : null,
    ogImage: text(detail.ogImage, 500),
    liveUrl: text(detail.liveUrl, 500),
    source: "awwwards",
    sourceUrl: text(detail.sourceUrl, 200),
    retrievedAt: text(detail.retrievedAt, 40),
    ...(detail.technologiesInferred === true ? { technologiesInferred: true, technologyEvidence: text(detail.technologyEvidence, 200) } : {}),
  };
  return picked.slug || picked.title ? picked : null;
}
function awardSiteMap(items) {
  const map = new Map();
  for (const s of (items || [])) if (s && s.slug) map.set(String(s.slug).toLowerCase(), s);
  return map;
}
function awardMergeSites(currentItems, sites) {
  const map = awardSiteMap(currentItems);
  let added = 0, updated = 0;
  for (const s of (sites || [])) {
    if (!s || !s.slug) continue;
    const k = String(s.slug).toLowerCase();
    if (map.has(k)) { map.set(k, { ...map.get(k), ...s }); updated++; }
    else { map.set(k, s); added++; }
  }
  let items = [...map.values()];
  if (items.length > AWARD_MAX_SITES) items = items.slice(items.length - AWARD_MAX_SITES);
  return { items, added, updated, total: items.length };
}
function awardMergeElements(currentItems, incoming) {
  const map = new Map();
  for (const e of (currentItems || [])) if (e && e.slug) map.set(String(e.slug), e);
  let added = 0;
  for (const e of (incoming || [])) {
    if (!e || !e.slug) continue;
    const k = String(e.slug);
    if (!map.has(k)) added++;
    map.set(k, e);
  }
  let items = [...map.values()];
  if (items.length > AWARD_MAX_ELEMENTS) items = items.slice(items.length - AWARD_MAX_ELEMENTS);
  return { items, added, total: items.length };
}
function awardRecordMotionRows(currentItems, study, iso) {
  const items = (currentItems || []).filter((m) => m.url !== study.url);
  items.unshift({ ...study, storedAt: iso });
  return items.slice(0, AWARD_MAX_MOTION);
}

function awardIdxBuiltins() {
  const g = globalThis.process && globalThis.process.getBuiltinModule ? globalThis.process.getBuiltinModule : null;
  if (typeof g !== "function") throw awardErr("UNSUPPORTED_OPERATION", "file persistence needs Node 22+ (process.getBuiltinModule)");
  const fs = g.call(globalThis.process, "node:fs");
  const path = g.call(globalThis.process, "node:path");
  const os = g.call(globalThis.process, "node:os");
  return { fs, path, os };
}
export function awardResolveDir(override) {
  const { path, os } = awardIdxBuiltins();
  if (override && String(override).trim()) {
    const p = String(override);
    if (p.includes("..")) throw awardErr("BAD_ARGS", "awards dir must not contain ..");
    return p;
  }
  const env = globalThis.process && globalThis.process.env ? globalThis.process.env.AURA_AWARDS_DIR : null;
  if (env && String(env).trim()) {
    if (String(env).includes("..")) throw awardErr("BAD_ARGS", "AURA_AWARDS_DIR must not contain ..");
    return String(env);
  }
  return path.join(os.homedir(), ".aura-mcp", "awards");
}
function awardIdxBad(m) { return awardErr("BAD_ARGS", m); }
// url watches may be stored canonically (slug) or as legacy raw records
// (the old code stored the lowercased URL); both reduce to the same target
// at match time so legacy entries keep working.
function awardUrlWatchTarget(pattern) {
  try { return awardWatchTargetSlug(pattern); } catch { return String(pattern || "").trim().toLowerCase(); }
}
function awardNewWatch({ kind, pattern, award } = {}, watches, iso) {
  if (!["studio", "tag", "url"].includes(kind)) throw awardIdxBad("watch kind must be studio|tag|url");
  if (typeof pattern !== "string" || !pattern.trim() || pattern.length > 120) throw awardIdxBad("watch pattern must be 1-120 chars");
  const clean = pattern.trim().toLowerCase();
  const stored = kind === "url" ? awardWatchTargetSlug(pattern) : clean;
  if (kind === "tag" && !/^[a-z0-9-]{2,60}$/.test(clean)) throw awardIdxBad("tag watch must be a slug like 'webgl'");
  if (award !== undefined && !["sotd", "developer", "honorable"].includes(award)) throw awardIdxBad("watch award must be sotd|developer|honorable");
  const list = watches || [];
  const duplicate = list.some((w) => w.kind === kind && (w.pattern === stored || (kind === "url" && awardUrlWatchTarget(w.pattern) === stored)));
  if (duplicate) throw awardIdxBad("duplicate watch: " + kind + ":" + stored);
  if (list.length >= AWARD_WATCH_MAX) throw awardIdxBad("too many watches (max 50)");
  return { kind, pattern: stored, ...(stored !== clean ? { input: pattern.trim() } : {}), award: award || null, createdAt: iso, lastCheckedAt: null, lastSlugs: null };
}
function awardRemoveWatch(watches, { kind, pattern } = {}) {
  const list = watches || [];
  const clean = String(pattern || "").trim().toLowerCase();
  const target = kind === "url" ? awardUrlWatchTarget(clean) : clean;
  const next = list.filter((w) => !(w.kind === kind && (w.pattern === clean || (kind === "url" && awardUrlWatchTarget(w.pattern) === target))));
  return { watches: next, removed: next.length < list.length };
}
function awardWatchHits(w, rows) {
  return rows.filter((s) => {
    if (w.kind === "url") return String(s.slug) === awardUrlWatchTarget(w.pattern);
    if (w.kind === "studio") return String(s.studio || "").toLowerCase().includes(w.pattern);
    return (s.tags || []).some((t) => String(t).toLowerCase().replace(/\W+/g, "-") === w.pattern);
  });
}
function awardCheckWatches(watches, rows, iso) {
  const deltas = [];
  const seeded = [];
  const next = (watches || []).map((w) => ({ ...w }));
  for (const w of next) {
    const hits = awardWatchHits(w, rows);
    const slugs = hits.map((s) => s.slug).sort();
    if (w.lastSlugs === null || w.lastSlugs === undefined) {
      w.lastCheckedAt = iso;
      w.lastSlugs = slugs;
      if (hits.length) seeded.push({ watch: { kind: w.kind, pattern: w.pattern }, baselineMatches: hits.map((s) => ({ slug: s.slug, title: s.title, sourceUrl: s.sourceUrl })) });
      continue;
    }
    const prev = new Set(w.lastSlugs || []);
    const fresh = hits.filter((s) => !prev.has(s.slug));
    w.lastCheckedAt = iso;
    w.lastSlugs = slugs;
    if (fresh.length) deltas.push({ watch: { kind: w.kind, pattern: w.pattern }, matches: fresh.map((s) => ({ slug: s.slug, title: s.title, sourceUrl: s.sourceUrl })) });
  }
  return { watches: next, deltas, seeded };
}

// Shared index contract. Both adapters below supply only storage primitives
// plus lifecycle operations; caps, clamps, watch/motion semantics and status
// shape live here so memory and persistent indexes cannot drift.
function createIndexContract({ root, files, now, read, write, getLock, lifecycle, withWriteLock = (fn) => fn() }) {
  const iso = () => new Date(now()).toISOString();
  function getStatus() {
    const meta = read("meta.json", awardEmptyMeta(now));
    const sites = read("sites.json", awardEmptySites(now));
    const elements = read("elements.json", awardEmptyElements(now));
    const motion = read("motion.json", awardEmptyMotion(now));
    const details = read("details.json", awardEmptyDetails(now));
    const tax = read("taxonomy.json", awardEmptyTax(now));
    const lock = getLock();
    const finishedAt = meta.indexStatus && meta.indexStatus.finishedAt;
    const finishedMs = finishedAt ? Date.parse(finishedAt) : NaN;
    const freshness = Number.isFinite(finishedMs) ? new Date(finishedMs).toISOString() : null;
    const stale = !Number.isFinite(finishedMs) || (now() - finishedMs >= AWARD_INDEX_STALE_MS);
    const crawl = meta.crawl ? {
      planId: meta.crawl.planId || null,
      cycle: meta.crawl.cycle || 1,
      pagesTotal: (meta.crawl.tags || []).length,
      pagesDone: (meta.crawl.done || []).length,
      complete: !!meta.crawl.finishedAt,
      startedAt: meta.crawl.startedAt || null,
      finishedAt: meta.crawl.finishedAt || null,
    } : null;
    const recovered = [];
    if (sites.corrupt) recovered.push("sites.json: " + sites.corrupt);
    if (elements.corrupt) recovered.push("elements.json: " + elements.corrupt);
    if (motion.corrupt) recovered.push("motion.json: " + motion.corrupt);
    if (details.corrupt) recovered.push("details.json: " + details.corrupt);
    if (tax.corrupt) recovered.push("taxonomy.json: " + tax.corrupt);
    if (meta.corrupt) recovered.push("meta.json: " + meta.corrupt);
    return {
      dir: root, version: AWARD_INDEX_VERSION,
      counts: { sites: (sites.items || []).length, elements: (elements.items || []).length, motion: (motion.items || []).length, details: (details.items || []).length, taxonomyFilters: (tax.filters || []).length, taxonomyColors: (tax.colors || []).length, watches: (meta.watches || []).length },
      freshness, stale,
      provenance: meta.provenance || null,
      progress: meta.indexStatus || null,
      pendingPages: meta.progress || [],
      completedPages: crawl ? crawl.pagesDone : (meta.progress || []).length,
      crawl,
      lock: lock ? { held: true, since: Number.isFinite(Date.parse(lock.startedAt)) ? new Date(lock.startedAt).toISOString() : null } : { held: false },
      ...(sites.corrupt ? { sitesCorrupt: sites.corrupt } : {}),
      ...(meta.corrupt ? { metaCorrupt: meta.corrupt } : {}),
      ...(recovered.length ? { recovered } : {}),
    };
  }
  function upsertSites(sites) {
    const doc = read("sites.json", awardEmptySites(now));
    const merged = awardMergeSites(doc.items, sites);
    write("sites.json", { version: AWARD_INDEX_VERSION, updatedAt: iso(), items: merged.items });
    return { added: merged.added, updated: merged.updated, total: merged.total };
  }
  function upsertElements(items) {
    const doc = read("elements.json", awardEmptyElements(now));
    const merged = awardMergeElements(doc.items, items);
    write("elements.json", { version: AWARD_INDEX_VERSION, updatedAt: iso(), items: merged.items });
    return { added: merged.added, total: merged.total };
  }
  // First evaluation of a watch seeds its baseline silently (deltas stay
  // empty). Detailed form discloses the seeds so callers can show what a
  // watch is now tracking; checkWatches keeps the pinned deltas-only shape.
  function checkWatchesDetailed() {
    return withWriteLock(() => {
      const meta = read("meta.json", awardEmptyMeta(now));
      const sites = read("sites.json", awardEmptySites(now));
      const result = awardCheckWatches(meta.watches, [...awardSiteMap(sites.items).values()], iso());
      meta.watches = result.watches;
      write("meta.json", meta);
      return { deltas: result.deltas, seeded: result.seeded };
    });
  }
  function normalizeDetailRecord(input) {
    if (!input || typeof input !== "object") throw awardIdxBad("detail record is required");
    const rawSlug = input.slug ?? (input.detail && input.detail.slug);
    if (!rawSlug) throw awardIdxBad("detail record needs a slug");
    const slug = awardNormalizeSlug(rawSlug);
    const detail = awardPickDetail({ ...(input.detail || input), slug });
    if (!detail) throw awardIdxBad("detail record needs detail data");
    return {
      slug,
      detail,
      sourceUrl: detail.sourceUrl || (typeof input.sourceUrl === "string" ? input.sourceUrl.slice(0, 200) : null),
      capturedAt: typeof input.capturedAt === "string" ? input.capturedAt.slice(0, 40) : iso(),
      ...(typeof input.parserVersion === "number" ? { parserVersion: input.parserVersion } : {}),
    };
  }
  function writeNormalizedDetailRecords(records) {
    const fresh = new Map(records.map((record) => [record.slug, record]));
    if (!fresh.size) return { stored: 0, total: (read("details.json", awardEmptyDetails(now)).items || []).length, slugs: [] };
    const doc = read("details.json", awardEmptyDetails(now));
    const existing = (doc.items || []).filter((x) => x && !fresh.has(x.slug));
    const items = [...fresh.values(), ...existing].slice(0, AWARD_MAX_DETAILS);
    write("details.json", { version: AWARD_INDEX_VERSION, updatedAt: iso(), items });
    return { stored: fresh.size, total: items.length, slugs: [...fresh.keys()] };
  }
  return {
    root,
    files,
    getStatus,
    listSites(limit = 50) {
      const doc = read("sites.json", awardEmptySites(now));
      return [...awardSiteMap(doc.items).values()].slice(0, awardListLimit(limit));
    },
    getSite(slug) {
      const n = awardNormalizeSlug(slug);
      const doc = read("sites.json", awardEmptySites(now));
      return awardSiteMap(doc.items).get(n) || null;
    },
    upsertSites,
    getTaxonomy() { return read("taxonomy.json", awardEmptyTax(now)); },
    setTaxonomy(tax) {
      const clean = awardCleanTaxonomy(tax);
      write("taxonomy.json", { version: AWARD_INDEX_VERSION, updatedAt: iso(), ...clean });
      return { colors: clean.colors.length, filters: clean.filters.length };
    },
    upsertElements,
    getDetail(slug) {
      const n = awardNormalizeSlug(slug);
      const doc = read("details.json", awardEmptyDetails(now));
      const rec = (doc.items || []).find((x) => x && x.slug === n);
      return rec || null;
    },
    upsertDetail(input) {
      return withWriteLock(() => {
        const record = normalizeDetailRecord(input);
        const got = writeNormalizedDetailRecords([record]);
        return { slug: record.slug, capturedAt: record.capturedAt, total: got.total };
      });
    },
    // lock:false is only valid for internal callers already holding the index lock.
    upsertDetails(records, { lock = true } = {}) {
      if (!Array.isArray(records)) throw awardIdxBad("detail records must be an array");
      const normalized = records.map(normalizeDetailRecord);
      return lock ? withWriteLock(() => writeNormalizedDetailRecords(normalized)) : writeNormalizedDetailRecords(normalized);
    },
    listElements(limit = 50) {
      const doc = read("elements.json", awardEmptyElements(now));
      return (doc.items || []).slice(0, awardListLimit(limit));
    },
    getElement(slug) {
      const doc = read("elements.json", awardEmptyElements(now));
      return (doc.items || []).find((e) => String(e.slug) === String(slug)) || null;
    },
    recordMotion(study) {
      if (!study || !study.url) throw awardIdxBad("motion study needs a url");
      const doc = read("motion.json", awardEmptyMotion(now));
      write("motion.json", { version: AWARD_INDEX_VERSION, updatedAt: iso(), items: awardRecordMotionRows(doc.items, study, iso()) });
      return study;
    },
    searchMotion({ library, easing, scrollModel, limit } = {}) {
      const doc = read("motion.json", awardEmptyMotion(now));
      return awardSearchMotionRows(doc.items || [], { library, easing, scrollModel }, limit);
    },
    watchAdd({ kind, pattern, award } = {}) {
      return withWriteLock(() => {
        const meta = read("meta.json", awardEmptyMeta(now));
        const rec = awardNewWatch({ kind, pattern, award }, meta.watches || [], iso());
        meta.watches = [...(meta.watches || []), rec];
        write("meta.json", meta);
        return rec;
      });
    },
    watchList() {
      const meta = read("meta.json", awardEmptyMeta(now));
      return meta.watches || [];
    },
    watchRemove({ kind, pattern } = {}) {
      return withWriteLock(() => {
        const meta = read("meta.json", awardEmptyMeta(now));
        const result = awardRemoveWatch(meta.watches, { kind, pattern });
        meta.watches = result.watches;
        write("meta.json", meta);
        return { removed: result.removed };
      });
    },
    checkWatchesDetailed,
    checkWatches: () => checkWatchesDetailed().deltas,
    ...lifecycle,
  };
}

export function createAwardIndex({ dir, now = () => Date.now() } = {}) {
  const { fs, path } = awardIdxBuiltins();
  const root = awardResolveDir(dir);
  fs.mkdirSync(root, { recursive: true });
  fs.mkdirSync(path.join(root, "captures"), { recursive: true });

  const fp = (name) => {
    if (!AWARD_FILES.includes(name) && name !== "lock.json") throw awardIdxBad("unknown index file: " + name);
    const full = path.join(root, name);
    if (path.relative(root, full).startsWith("..")) throw awardIdxBad("path traversal blocked");
    return full;
  };
  function readJson(name, fallback) {
    try {
      if (!fs.existsSync(fp(name))) return fallback;
      const raw = fs.readFileSync(fp(name), "utf8");
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === "object" && parsed.version !== undefined && parsed.version !== AWARD_INDEX_VERSION && name !== "lock.json") {
        return { ...fallback, version: AWARD_INDEX_VERSION, migratedFrom: parsed.version, updatedAt: new Date(now()).toISOString() };
      }
      return parsed;
    } catch (e) {
      // Corrupt file: quarantine + safe empty (never throw away the session).
      try {
        const bad = fp(name) + ".corrupt-" + now();
        fs.renameSync(fp(name), bad);
      } catch { /* ignore */ }
      const err = awardErr("INDEX_CORRUPT", name + " was corrupt and was quarantined; index rebuilt empty (" + String((e && e.message) || e).slice(0, 120) + ")");
      return { ...fallback, corrupt: err.message, recoveredAt: new Date(now()).toISOString() };
    }
  }
  function writeAtomic(name, obj) {
    const full = fp(name);
    const tmp = full + ".tmp-" + now() + "-" + Math.floor(Math.random() * 1e6);
    fs.writeFileSync(tmp, JSON.stringify(obj, null, 1), "utf8");
    fs.renameSync(tmp, full);
  }
  const emptyTax = () => awardEmptyTax(now);
  const emptyMeta = () => awardEmptyMeta(now);
  // Exclusive-create lock (O_EXCL): two processes racing for the same index
  // cannot both believe they own it. A stale/corrupt lock is removed and the
  // create retried once; if another process wins the retry, this caller gets
  // INDEX_BUSY. Stale takeover remains best-effort.
  function acquireLock() {
    const lockFile = path.join(root, "lock.json");
    const payload = JSON.stringify({ startedAt: now(), pid: (globalThis.process && globalThis.process.pid) || 0 });
    for (let attempt = 0; attempt < 2; attempt++) {
      let fd = null;
      try {
        fd = fs.openSync(lockFile, "wx");
        fs.writeFileSync(fd, payload, "utf8");
        return;
      } catch (e) {
        if (fd !== null) { try { fs.closeSync(fd); } catch { /* already closed */ } fd = null; try { fs.rmSync(lockFile, { force: true }); } catch { /* never mask */ } }
        if (!e || e.code !== "EEXIST") throw e;
        let prev = null;
        try { prev = JSON.parse(fs.readFileSync(lockFile, "utf8")); } catch { prev = null; }
        if (prev && (now() - (prev.startedAt || 0)) < AWARD_LOCK_STALE_MS) {
          throw awardErr("INDEX_BUSY", "another index run is in progress (lock held since " + new Date(prev.startedAt).toISOString() + ")");
        }
        // Stale or corrupt: remove and retry the exclusive create. Another
        // process may win the retry first — then EEXIST is re-evaluated above.
        try { fs.rmSync(lockFile, { force: true }); } catch { /* retry decides */ }
      } finally {
        if (fd !== null) { try { fs.closeSync(fd); } catch { /* already closed */ } }
      }
    }
    throw awardErr("INDEX_BUSY", "another index run is in progress (lock contested)");
  }
  function releaseLock() { try { fs.rmSync(path.join(root, "lock.json"), { force: true }); } catch { /* never mask */ } }
  // Lock must wrap the whole cycle: acquire first, release in finally; an
  // INDEX_BUSY throw from acquire never releases someone else's lock.
  const withLock = async (fn) => { acquireLock(); try { return await fn(); } finally { releaseLock(); } };
  const withLockSync = (fn) => { acquireLock(); try { return fn(); } finally { releaseLock(); } };
  const annualDeps = () => ({ core, readJson, writeAtomic, emptyMeta, now, parserVersion: AWARD_PARSER_VERSION });
  const runCrawl = async (args, cycleArgs) => {
    try {
      return await runCycle(cycleArgs);
    } catch (e) {
      if (awardIsBlockedError(e) && args && args.client && typeof args.client.getAwardJson === "function") {
        return awardSyncAnnual({ ...annualDeps(), client: args.client, fallbackFrom: "blocked-" + (e.status || 403), maxPages: cycleArgs.maxPages });
      }
      throw e;
    }
  };
  const annualNewWinners = (client, { award, fallbackFrom }) => awardAnnualNewWinners({ ...annualDeps(), client, award, fallbackFrom });

  // One crawl cycle. Caller holds the lock. Returns a report naming the plan,
  // what was fetched this call, and what remains.
  const runCycle = async ({ client, action = "rebuild", tags = null, maxPages = 5, log = () => {}, fresh = false } = {}) => {
    if (!client || typeof client.getAwardHtml !== "function") throw awardIdxBad(action + " needs an award client");
    const startedAt = now();
    const iso = (t = now()) => new Date(t).toISOString();
    const budget = Math.max(1, Math.min(Number(maxPages) || 5, 20));
    const crawlView = (plan) => ({ planId: plan.planId || null, cycle: plan.cycle || 1, pagesTotal: plan.tags.length, pagesDone: plan.done.length, complete: !!plan.finishedAt, startedAt: plan.startedAt || null, finishedAt: plan.finishedAt || null });
    try {
      let meta = readJson("meta.json", emptyMeta());
      const explicit = Array.isArray(tags) && tags.length ? tags.map(String).slice(0, 200) : null;
      const stored = meta.crawl && Array.isArray(meta.crawl.tags) && meta.crawl.tags.length
        ? { ...meta.crawl, tags: meta.crawl.tags.map(String).slice(0, 200), done: (meta.crawl.done || []).map(String) }
        : null;
      if (action === "resume" && stored && stored.finishedAt) {
        // Completed cycle: resume is an explicit no-op, not a silent recrawl.
        return { pagesDone: 0, pagesTotal: stored.tags.length, sitesIndexed: 0, skipped: stored.done.length, completedPages: stored.done.length, complete: true, continued: false, crawl: crawlView(stored), note: "crawl cycle already complete (" + stored.done.length + "/" + stored.tags.length + " pages); use action:refresh to start a new cycle" };
      }
      const explicitMatches = !!(explicit && stored && [...stored.tags].sort().join("|") === [...explicit].sort().join("|"));
      const tagsIgnored = !!(explicit && action === "resume" && stored && !explicitMatches);
      const continueStored = !!(stored && !stored.finishedAt && !fresh && (action === "resume" || !explicit || explicitMatches));
      let plan = null;
      const continued = continueStored;
      if (continueStored) plan = stored;
      if (!plan) {
        // A new plan needs the tag list: explicit tags, or the taxonomy
        // (bootstrapped with one fetch when the index has none yet).
        let wanted = explicit;
        if (!wanted) {
          let tax = readJson("taxonomy.json", emptyTax());
          if (!(tax.filters || []).length) {
            const { html } = await client.getAwardHtml("/websites/");
            tax = { version: AWARD_INDEX_VERSION, updatedAt: iso(), ...awardParseCategories(html) };
            if (!(tax.filters || []).length) throw awardErr("UPSTREAM_ERROR", "awwwards layout may have changed: parsed 0 categories");
            writeAtomic("taxonomy.json", tax);
          }
          wanted = (tax.filters || []).map(String).slice(0, 200);
        }
        if (!wanted.length) throw awardErr("UPSTREAM_ERROR", "no taxonomy to crawl; index has no filters");
        // Legacy checkpoint (a cycle from before plans existed): keep the
        // completed pages that are still part of this plan.
        const seedDone = [];
        if (!fresh && !stored && Array.isArray(meta.progress)) {
          for (const t of meta.progress.map(String)) if (wanted.includes(t) && !seedDone.includes(t)) seedDone.push(t);
        }
        plan = { planId: "cycle-" + startedAt, cycle: ((stored && stored.cycle) || 0) + 1, tags: wanted, done: seedDone, sitesIndexed: 0, startedAt: iso(), finishedAt: null };
        // Re-read meta after the taxonomy await so watches/baselines survive.
        meta = readJson("meta.json", emptyMeta());
        meta.crawl = plan;
        meta.progress = [...plan.done];
        meta.updatedAt = iso();
        writeAtomic("meta.json", meta);
      }
      let pagesFetched = 0, sitesIndexed = 0;
      const skippedAtStart = plan.done.length;
      for (const tag of plan.tags) {
        if (plan.done.includes(tag)) continue;
        if (pagesFetched >= budget) break;
        const { html } = await client.getAwardHtml("/websites/" + encodeURIComponent(tag) + "/");
        const scan = awardParseListingEx(html);
        // Drift (collectable markup we can no longer read) aborts the cycle
        // with a named reason; a legitimately empty/filtered page is just 0
        // sites and the plan moves on.
        if (scan.diagnostics.verdict === "drift-empty") {
          throw awardErr("UPSTREAM_ERROR", "awwwards collector drift on /websites/" + tag + "/: no readable cards (parser v" + AWARD_PARSER_VERSION + ", blobs=" + scan.diagnostics.blobs + ", malformed=" + scan.diagnostics.malformed + ") — page not indexed, checkpoint kept");
        }
        const sites = scan.sites;
        if (sites.length) core.upsertSites(sites.map((s) => ({ ...s, tags: [...new Set([...(s.tags || []), tag])] })));
        sitesIndexed += sites.length;
        pagesFetched++;
        plan.done.push(tag);
        plan.sitesIndexed = (plan.sitesIndexed || 0) + sites.length;
        meta = readJson("meta.json", emptyMeta());
        meta.crawl = plan;
        meta.progress = [...plan.done];
        meta.updatedAt = iso();
        writeAtomic("meta.json", meta);
        log("[" + plan.done.length + "/" + plan.tags.length + "] " + tag + ": " + sites.length + " sites" + (sites.length ? "" : " (legit empty page)"));
      }
      const complete = plan.done.length >= plan.tags.length;
      if (complete) plan.finishedAt = iso();
      meta = readJson("meta.json", emptyMeta());
      meta.crawl = plan;
      meta.progress = complete ? [] : [...plan.done];
      if (complete) {
        meta.indexStatus = { startedAt: plan.startedAt, finishedAt: plan.finishedAt, pagesDone: plan.done.length, pagesTotal: plan.tags.length, sitesIndexed: plan.sitesIndexed || 0, source: "html-crawl" };
        meta.provenance = { source: "html-crawl", endpoint: "/websites/", fetchedAt: plan.finishedAt, pages: plan.done.length, sites: plan.sitesIndexed || 0 };
      }
      meta.updatedAt = iso();
      writeAtomic("meta.json", meta);
      const out = { pagesDone: pagesFetched, pagesTotal: plan.tags.length, sitesIndexed, skipped: skippedAtStart, completedPages: plan.done.length, complete, continued, crawl: crawlView(plan) };
      if (complete) out.note = "crawl cycle complete (" + plan.done.length + "/" + plan.tags.length + " pages); refresh starts a new cycle";
      // Completes mid-call only when the plan finished exactly at the budget boundary.
      else if (pagesFetched >= budget) out.note = "page budget reached (" + pagesFetched + " this call, " + plan.done.length + "/" + plan.tags.length + " total); action:resume continues the same plan";
      else out.note = "no pending pages fetched";
      if (tagsIgnored) out.note = "tags argument ignored: resume continues the stored plan | " + out.note;
      return out;
    } catch (e) {
      try {
        const meta = readJson("meta.json", emptyMeta());
        meta.indexStatus = { ...(meta.indexStatus || {}), lastError: String((e && e.message) || e).slice(0, 300) };
        writeAtomic("meta.json", meta);
      } catch { /* never mask */ }
      throw e;
    }
  };

  const runNewWinners = async ({ client, award = "sotd" } = {}) => {
    if (!client || (typeof client.getAwardHtml !== "function" && typeof client.getAwardJson !== "function")) throw awardIdxBad("newWinners needs an award client");
    if (!AWARD_FILTERS[award]) throw awardIdxBad("award must be sotd|developer|honorable");
    let html;
    if (typeof client.getAwardHtml !== "function") {
      return annualNewWinners(client, { award, fallbackFrom: "no-html-client" });
    }
    try {
      ({ html } = await client.getAwardHtml("/" + AWARD_FILTERS[award] + "/"));
    } catch (e) {
      if (awardIsBlockedError(e) && typeof client.getAwardJson === "function") return annualNewWinners(client, { award, fallbackFrom: "blocked-" + (e.status || 403) });
      throw e;
    }
    const scan = awardParseListingEx(html);
    const parsed = scan.sites;
    const diag = scan.diagnostics;
    const parserStamp = { parserVersion: AWARD_PARSER_VERSION, verdict: diag.verdict, blobs: diag.blobs, malformed: diag.malformed };
    const meta = readJson("meta.json", emptyMeta());
    const key = "baseline_" + award;
    const prev = meta.baselines && meta.baselines[key];
    const day = new Date(now()).toISOString().slice(0, 10);
    if (diag.verdict === "drift-empty") {
      return { day, seeded: false, newWinners: [], totalInListing: 0, degraded: true, parser: parserStamp, note: "listing returned no readable cards (collector drift?); baseline preserved — retry later" };
    }
    if (!parsed.length) {
      const prevSlugs = (prev && prev.slugs) || [];
      if (prevSlugs.length) return { day, seeded: false, newWinners: [], totalInListing: 0, degraded: true, parser: parserStamp, note: "listing had 0 readable cards; kept the previous baseline of " + prevSlugs.length + " slugs so nothing is re-reported as new" };
      if (!prev) {
        meta.baselines = { ...(meta.baselines || {}), [key]: { slugs: [], at: new Date(now()).toISOString() } };
        writeAtomic("meta.json", meta);
        return { day, seeded: true, newWinners: [], totalInListing: 0, parser: parserStamp, note: "baseline seeded empty; this listing had no readable cards (not drift)" };
      }
      return { day, seeded: false, newWinners: [], totalInListing: 0, parser: parserStamp };
    }
    const slugs = parsed.map((s) => s.slug);
    if (!prev) {
      meta.baselines = { ...(meta.baselines || {}), [key]: { slugs, at: new Date(now()).toISOString() } };
      writeAtomic("meta.json", meta);
      core.upsertSites(parsed);
      return { day, seeded: true, newWinners: [], totalInListing: parsed.length, parser: parserStamp, note: "baseline seeded; no historical delta available yet" };
    }
    const seen = new Set(prev.slugs || []);
    const fresh = parsed.filter((s) => !seen.has(s.slug));
    meta.baselines[key] = { slugs, at: new Date(now()).toISOString() };
    writeAtomic("meta.json", meta);
    core.upsertSites(parsed);
    return { day, seeded: false, newWinners: fresh, totalInListing: parsed.length, parser: parserStamp };
  };
  const core = createIndexContract({
    root,
    files: AWARD_FILES,
    now,
    read: readJson,
    write: writeAtomic,
    withWriteLock: withLockSync,
    getLock: () => {
      try {
        const lockFile = path.join(root, "lock.json");
        if (fs.existsSync(lockFile)) return JSON.parse(fs.readFileSync(lockFile, "utf8"));
      } catch { return { unreadable: true }; }
      return null;
    },
    lifecycle: {
      // Index lifecycle: crawl tag pages via client, resumable, bounded.
      // A "cycle" is one plan (full tag list) plus a done-checkpoint set.
      // rebuild continues an unfinished cycle, or starts a new one when the
      // previous cycle completed; resume only continues pending work and
      // reports an explicit no-op when the cycle is complete; refresh resets
      // and starts a new cycle after the lock is held (no pre-lock mutation).
      // maxPages caps fetches per call, so a plan advances across calls
      // instead of restarting the same prefix every resume.
      async rebuild(args = {}) { return withLock(() => runCrawl(args, { ...args, action: "rebuild" })); },
      async resume(args = {}) { return withLock(() => runCrawl(args, { ...args, action: "resume" })); },
      async refresh(args = {}) { return withLock(() => runCrawl(args, { ...args, action: "refresh", fresh: true })); },
      // Winners: baseline seed then delta. Drift or an empty listing never
      // wipes the baseline — otherwise every known winner would be re-reported
      // as new on the next healthy fetch.
      async newWinners(args = {}) {
        return withLock(() => runNewWinners(args));
      },
    },
  });
  return core;
}

export function createMemoryAwardIndex({ now = () => Date.now() } = {}) {
  const docs = new Map();
  const read = (name, fallback) => (docs.has(name) ? structuredClone(docs.get(name)) : fallback);
  const write = (name, obj) => { docs.set(name, structuredClone(obj)); };
  const unsupported = (message) => async () => { throw awardErr("UNSUPPORTED_OPERATION", message); };
  return createIndexContract({
    root: "(memory)",
    files: [],
    now,
    read,
    write,
    getLock: () => null,
    lifecycle: {
      rebuild: unsupported("rebuild needs a persistent index + award client"),
      resume: unsupported("resume needs a persistent index + award client"),
      refresh: unsupported("refresh needs a persistent index + award client"),
      newWinners: unsupported("new_winners needs a persistent index + award client; wire the server default"),
    },
  });
}
