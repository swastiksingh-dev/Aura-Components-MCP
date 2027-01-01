// Module: awards-core — shared constants, error helpers, slug/url helpers and
// pure aggregation helpers used across the award seams. Only the leaf version
// stamp is imported, so every other award module may depend on this one
// without risking a cycle.
import { PKG_VERSION } from './version-stamp.mjs';
export const AWARD_SCHEMA_VERSION = 1;
export const AWARD_BASE_URL = "https://www.awwwards.com";
export const AWARD_ASSETS_URL = "https://assets.awwwards.com";
// Honest tool UA (no disguised browser string): Awwwards' edge blocks
// browser-like UAs with HTTP 403 while accepting the plain MCP identifier.
export const AWARD_USER_AGENT = "aura-components-mcp/" + PKG_VERSION;
export const AWARD_ALLOWED_HOSTS = ["www.awwwards.com", "awwwards.com", "assets.awwwards.com"];
export const AWARD_TIMEOUT_MS = 10000;
export const AWARD_MAX_BYTES = 2 * 1024 * 1024;
export const AWARD_RATE_MS = 1000;
export const AWARD_FILTERS = { sotd: "websites/sites_of_the_day", developer: "websites/developer", honorable: "websites/honorable" };
export const AWARD_FILTER_NAMES = ["sotd", "developer", "honorable"];
export const AWARD_SECTIONS = ["hero", "proof", "features", "showcase", "pricing", "testimonials", "faq", "cta", "footer"];

export function awardErr(code, message) {
  const e = new Error(message);
  e.code = code;
  return e;
}
export function awardBad(message) { return awardErr("BAD_ARGS", message); }
export function awardNotFound(message) { return awardErr("NOT_FOUND", message); }
export function awardUpstream(message) { return awardErr("UPSTREAM_ERROR", message); }

export function awardNormalizeSlug(s) {
  const v = String(s ?? "").trim().toLowerCase().replace(/[^a-z0-9-]+/g, "-").replace(/-+/g, "-").replace(/^-|-$/g, "");
  if (!v || v.length > 120) throw awardBad("slug must be 1-120 chars of [a-z0-9-], got: " + String(s).slice(0, 80));
  return v;
}
// Watches of kind "url" target a site slug. Accept either a bare slug or a
// canonical Awwwards site URL and reduce both to the same slug, so a stored
// watch always compares equal to the indexed slug (legacy raw-URL records
// are normalized at match time too).
export function awardWatchTargetSlug(raw) {
  const s = String(raw ?? "").trim();
  if (!s) throw awardBad("url watch needs a site slug or an awwwards /sites/<slug> url");
  let slug = s;
  if (/^https?:\/\//i.test(s)) {
    let u;
    try { u = new URL(s); } catch { throw awardBad("url watch is not a parseable url: " + s.slice(0, 120)); }
    const host = u.hostname.toLowerCase();
    if (!AWARD_ALLOWED_HOSTS.includes(host)) throw awardBad("url watch must point at awwwards.com, got: " + host);
    const m = /^\/sites\/([^/]+)\/?$/.exec(u.pathname);
    if (!m) throw awardBad("url watch must be an awwwards.com/sites/<slug> url, got path: " + u.pathname.slice(0, 120));
    slug = m[1];
  }
  return awardNormalizeSlug(slug);
}

// ---- URL builders ----
export function awardSiteUrl(slug) { return AWARD_BASE_URL + "/sites/" + awardNormalizeSlug(slug); }
export function awardThumbnailUrl(thumbPath, size = 880) {
  const dim = size === 440 ? "440_330" : "880_660";
  return AWARD_ASSETS_URL + "/awards/media/cache/thumb_" + dim + "/" + String(thumbPath).replace(/^\/+/, "");
}
export function awardElementUrl(mediaPath) { return AWARD_ASSETS_URL + "/awards/" + String(mediaPath).replace(/^\/+/, ""); }

// ---- Shared pure helpers (frequency + relative luminance) ----
export function awardFreq(rows) {
  const by = new Map();
  for (const r of rows) for (const v of new Set((r.values || []).map((x) => String(x).toLowerCase()).filter(Boolean))) {
    if (!by.has(v)) by.set(v, new Set());
    by.get(v).add(r.slug);
  }
  return [...by].map(([value, slugs]) => ({ value, frequency: slugs.size, sourceSlugs: [...slugs].sort() }))
    .sort((a, b) => (b.frequency - a.frequency) || a.value.localeCompare(b.value));
}
export function awardLuminance(hex) {
  try {
    const ch = hex.slice(1).match(/.{2}/g).map((p) => parseInt(p, 16) / 255).map((c) => (c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4)));
    return 0.2126 * ch[0] + 0.7152 * ch[1] + 0.0722 * ch[2];
  } catch { return 0.5; }
}
