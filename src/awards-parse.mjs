// Module: awards-parse — entity helpers and fixture-driven award page parsers
// (listing, detail, categories, elements, element gallery/page).
// Depends only on awards-core.
import { awardNormalizeSlug, awardSiteUrl, awardElementUrl, AWARD_BASE_URL } from './awards-core.mjs';

// ---- Entity helpers ----
const AWARD_ENTITIES = { "&quot;": '"', "&amp;": "&", "&#039;": "'", "&#39;": "'", "&lt;": "<", "&gt;": ">", "&nbsp;": " " };
export function awardDecodeEntities(s) {
  return String(s ?? "").replace(/&(?:quot|amp|#0?39|lt|gt|nbsp);/g, (e) => AWARD_ENTITIES[e] ?? e);
}
export function awardStripTags(s) {
  return awardDecodeEntities(String(s ?? "").replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim();
}

// ---- Parsers (scoped, fixture-driven, resilient to missing fields) ----
const AWARD_LABELS = { sotd: "Site of the Day", dev: "Developer Award", hm: "Honorable Mention", sotm: "Site of the Month", mobile: "Mobile Excellence", ecom: "E-Commerce Award" };
// Bump when the listing parser's expectations about upstream markup change;
// diagnostics carry it so callers can tell "page is empty" from "parser can
// no longer read the page" without guessing.
export const AWARD_PARSER_VERSION = 1;
const AWARD_FIELD_BOUNDS = { slug: 120, title: 200, tag: 40, tags: 20, studio: 120, liveUrl: 500, thumb: 500 };
function awardBoundStr(v, max) { return String(v ?? "").slice(0, max); }
export function awardParseListingEx(html) {
  const src = String(html || "");
  const diagnostics = { parserVersion: AWARD_PARSER_VERSION, bytes: src.length, blobs: 0, parsed: 0, filtered: 0, malformed: 0, anchors: 0, verdict: "empty-input" };
  if (!src) return { sites: [], diagnostics };
  const sites = [];
  const seen = new Set();
  const parts = src.split('data-collectable-model-value="');
  const blobParts = parts.slice(1);
  diagnostics.blobs = blobParts.length;
  for (const part of blobParts) {
    const end = part.indexOf('">');
    if (end < 0 || end > 20000) { diagnostics.malformed++; continue; }
    let meta;
    try { meta = JSON.parse(awardDecodeEntities(part.slice(0, end))); } catch { diagnostics.malformed++; continue; }
    if (!meta || !meta.slug || !meta.title) { diagnostics.filtered++; continue; }
    if (meta.type && meta.type !== "submission") { diagnostics.filtered++; continue; }
    const slug = awardBoundStr(String(meta.slug).toLowerCase(), AWARD_FIELD_BOUNDS.slug);
    if (seen.has(slug)) { diagnostics.filtered++; continue; }
    const card = part.slice(end, end + 8000);
    const detailMatch = card.match(/href="(\/sites\/[^"#?]+)"/);
    if (!detailMatch) { diagnostics.filtered++; continue; }
    const liveMatch = card.match(/class="figure-rollover__bt"[^>]*href="(https?:\/\/[^"]+)"/);
    const awards = [...new Set([...card.matchAll(/budget-tag--([a-z-]+)/g)].map((m) => AWARD_LABELS[m[1]] ?? m[1]))];
    const studioMatch = card.match(/avatar-name__title">([^<]+)</);
    seen.add(slug);
    sites.push({
      slug,
      title: awardBoundStr(awardDecodeEntities(meta.title).trim(), AWARD_FIELD_BOUNDS.title),
      createdAt: Number(meta.createdAt) || 0,
      tags: Array.isArray(meta.tags) ? meta.tags.map((t) => awardBoundStr(awardDecodeEntities(t), AWARD_FIELD_BOUNDS.tag)).filter(Boolean).slice(0, AWARD_FIELD_BOUNDS.tags) : [],
      thumbnailPath: (meta.images && meta.images.thumbnail) ? awardBoundStr(meta.images.thumbnail, AWARD_FIELD_BOUNDS.thumb) : "",
      liveUrl: liveMatch ? awardBoundStr(awardDecodeEntities(liveMatch[1]), AWARD_FIELD_BOUNDS.liveUrl) : null,
      detailPath: detailMatch[1],
      awards,
      studio: studioMatch ? awardBoundStr(awardDecodeEntities(studioMatch[1]).trim(), AWARD_FIELD_BOUNDS.studio) : null,
      source: "awwwards",
      sourceUrl: AWARD_BASE_URL + detailMatch[1],
    });
  }
  // Fallback: plain /sites/ anchors only when the blob scheme is entirely
  // absent (true drift). Filtered blobs (collections, untitled) mean the
  // parser saw the page correctly and found no sites — return empty.
  if (!sites.length && !blobParts.length) {
    const anchors = [...src.matchAll(/href="\/sites\/([a-z0-9-]{1,120})\/?"[^>]*>([^<]{1,120})</gi)];
    for (const m of anchors) {
      const slug = m[1].toLowerCase();
      if (seen.has(slug)) continue;
      seen.add(slug);
      sites.push({ slug, title: awardStripTags(m[2]) || slug, createdAt: 0, tags: [], thumbnailPath: "", liveUrl: null, detailPath: "/sites/" + slug, awards: [], studio: null, source: "awwwards", sourceUrl: AWARD_BASE_URL + "/sites/" + slug });
      if (sites.length >= 50) break;
    }
    diagnostics.anchors = sites.length;
  }
  diagnostics.parsed = sites.length;
  // Verdict: "ok" whenever cards were read. With zero cards, distinguish a
  // page the parser understood (filtered/empty listing) from markup it can
  // no longer read (drift) — callers can keep trust on the former and warn
  // or abort on the latter instead of treating 0 as an error everywhere.
  if (sites.length) diagnostics.verdict = "ok";
  else if (diagnostics.malformed > 0) diagnostics.verdict = "drift-empty";
  else if (blobParts.length > 0) diagnostics.verdict = "filtered-empty";
  else if (/awwwards|data-collectable|\/sites\//i.test(src)) diagnostics.verdict = "empty-listing";
  else diagnostics.verdict = "drift-empty";
  return { sites, diagnostics };
}
export function awardParseListing(html) {
  return awardParseListingEx(html).sites;
}
export function awardIsNomineePage(html) { return /<h2 class="text-default">\s*Nominee\b/.test(String(html || "")); }
export function awardParseScore(html) {
  const m = /c-heading-score__note[^>]*>[^<]*?([\d]+(?:\.\d{1,2})?)/.exec(String(html || ""));
  return m ? parseFloat(m[1]) : null;
}
export function awardParseDetail(html, slug) {
  const src = String(html || "");
  const norm = awardNormalizeSlug(slug);
  const palette = [...new Set([...src.matchAll(/<strong>HEX<\/strong>\s*#([0-9A-Fa-f]{6})/g)].map((m) => "#" + m[1].toUpperCase()))];
  const techTitle = src.search(/Technologies\s*(&|&amp;)\s*Tools<\/h2>/);
  const techIdx = techTitle >= 0 ? techTitle : -1;
  const techSection = techIdx >= 0 ? src.slice(techIdx, techIdx + 6000) : "";
  const technologies = [...new Set([...techSection.matchAll(/class="button button--tag"[^>]*>([^<]+)</g)].map((m) => awardStripTags(m[1])))].filter(Boolean);
  const elStart = src.indexOf(">Elements</h2>");
  const elEnd = elStart >= 0 ? src.indexOf(">Color Palette</h2>", elStart) : -1;
  const elSection = elStart >= 0 && elEnd > elStart ? src.slice(elStart, elEnd) : "";
  const elements = [...elSection.matchAll(/collectableTitle&quot;:&quot;(.+?)&quot;/g)].map((m) => awardDecodeEntities(m[1])).filter(Boolean);
  const awards = [...src.matchAll(/(Site of the Day|Developer Award|Honorable Mention|Site of the Month|Mobile Excellence|E-Commerce Award)\s*[-–]\s*([A-Z][a-z]+ \d{1,2}, \d{4})/g)].map((m) => ({ title: m[1], date: m[2] }));
  const descIdx = src.indexOf(">Description</h2>");
  const descMatch = descIdx >= 0 ? src.slice(descIdx, descIdx + 3000).match(/<h3 class="heading-6">([\s\S]{0,2000}?)<\/h3>/) : null;
  const curated = descMatch ? awardStripTags(descMatch[1]) || null : null;
  const ogDesc = (src.match(/property="og:description" content="([^"]*)"/) || [])[1];
  const ogImage = (src.match(/property="og:image" content="([^"]+)"/) || [])[1];
  const h1 = src.match(/<h1 class="heading-1[^"]*">\s*<a href="(https?:\/\/(?!www\.awwwards\.com|assets\.awwwards\.com)[^"]+)"[^>]*>([\s\S]*?)<\/a>/);
  const liveFallback = h1 ? null : src.match(/href="(https?:\/\/(?!www\.awwwards\.com|assets\.awwwards\.com)[^"]+)"[^>]*target="_blank" rel="noopener"/);
  const titleMatch = src.match(/property="og:title" content="([^"]+)"/);
  return {
    slug: norm,
    title: titleMatch ? awardDecodeEntities(titleMatch[1]) : (h1 ? awardStripTags(h1[2]) : null),
    description: curated ?? (ogDesc ? awardDecodeEntities(ogDesc).trim() || null : null),
    palette, technologies, elements, awards,
    nominee: awardIsNomineePage(src),
    score: awardParseScore(src),
    ogImage: ogImage ? awardDecodeEntities(ogImage) : null,
    liveUrl: (h1 && h1[1]) || (liveFallback && liveFallback[1]) ? awardDecodeEntities((h1 && h1[1]) || liveFallback[1]) : null,
    source: "awwwards",
    sourceUrl: awardSiteUrl(norm),
    retrievedAt: new Date().toISOString(),
  };
}
export function awardParseCategories(html) {
  const src = String(html || "");
  const colors = [...new Set([...src.matchAll(/href="\/websites\/%23([0-9A-Fa-f]{6})\/"/g)].map((m) => "#" + m[1].toUpperCase()))].sort();
  const filters = [...new Set([...src.matchAll(/href="\/websites\/([a-z0-9-]{2,60})\/"/g)].map((m) => m[1]))].filter((s) => s !== "sites_of_the_day").sort();
  return { colors, filters };
}
export function awardParseElementsSection(html) {
  const src = String(html || "");
  const start = src.indexOf(">Elements</h2>");
  if (start < 0) return null;
  const end = src.indexOf(">Color Palette</h2>", start);
  const section = end > start ? src.slice(start, end) : src.slice(start);
  const out = [];
  for (const part of section.split('data-collectable-model-value="').slice(1)) {
    const stop = part.indexOf('">');
    if (stop < 0) continue;
    let blob;
    try { blob = JSON.parse(awardDecodeEntities(part.slice(0, stop))); } catch { continue; }
    const mp = blob && blob.collectableImage;
    if (typeof mp === "string" && /^(element|external)\//.test(mp)) out.push({ title: awardDecodeEntities(String(blob.collectableTitle ?? "")), mediaPath: mp });
  }
  return out;
}
export function awardParseElementGallery(html) {
  const src = String(html || "");
  const slugs = [...new Set([...src.matchAll(/href="\/inspiration\/([\w-]{1,120})\/?"/g)].map((m) => m[1]))];
  return slugs;
}
export function awardParseElementPage(html) {
  const src = String(html || "");
  const slug = (src.match(/rel="canonical" href="[^"]*?\/inspiration\/([\w-]{1,120})\/?"/) || [])[1] ?? awardParseElementGallery(src)[0] ?? null;
  if (!slug) return null;
  const titleRaw = (src.match(/<h1[^>]*>\s*([\s\S]{2,200}?)\s*(?:<small>from<\/small>|<\/h1>)/) || [])[1];
  const authorRaw = (src.match(/from<\/small>\s*<a(?:[^>"']|"[^"]*"|'[^']*')*>\s*([\s\S]{2,120}?)<\/a>/) || [])[1];
  const siteSlug = (src.match(/from<\/small>\s*<a[^>]*?href="\/sites\/([\w-]{1,120})"/) || [])[1] ?? null;
  const builtI = src.indexOf("was built with...</p>");
  const builtWith = [];
  if (builtI >= 0) for (const t of src.slice(builtI, builtI + 2000).matchAll(/button--tag[^>]*>([^<]{2,30})</g)) {
    const v = t[1].trim();
    if (v && !builtWith.includes(v)) builtWith.push(v);
  }
  let mediaPath = null;
  for (const part of src.split('data-collectable-model-value="').slice(1)) {
    const stop = part.indexOf('"');
    if (stop < 0) continue;
    try {
      const blob = JSON.parse(awardDecodeEntities(part.slice(0, stop)));
      if (blob && blob.collectableImage) { mediaPath = blob.collectableImage; break; }
    } catch { /* ignore */ }
  }
  const category = (src.match(/href="\/elements\/([\w-]{1,60})\/"/) || [])[1] ?? null;
  return {
    slug,
    title: titleRaw ? awardStripTags(titleRaw) : slug,
    author: authorRaw ? awardStripTags(authorRaw) : null,
    siteSlug, builtWith,
    related: awardParseElementGallery(src).filter((s) => s !== slug).slice(0, 12),
    mediaPath, mediaType: mediaPath ? (mediaPath.endsWith(".mp4") ? "video" : "image") : null,
    mediaUrl: mediaPath ? awardElementUrl(mediaPath) : null,
    category,
    source: "awwwards",
    sourceUrl: AWARD_BASE_URL + "/inspiration/" + slug,
  };
}
