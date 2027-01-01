// Module: awards-score — deterministic local ranking, alias expansion,
// suggestions, site shaping/ideas, technology families and site comparison.
// Depends only on awards-core.
import { awardSiteUrl, awardThumbnailUrl, awardFreq, awardLuminance } from './awards-core.mjs';

// ---- Deterministic local ranking (token + prefix + BM25-style idf) ----
const AWARD_STOP = new Set("a,an,the,for,with,and,or,of,to,in,on,my,new,also,that,this,from,into,plus,vs,top,best,up,site,website,web,design".split(","));
export function awardTokens(q, max = 6) {
  return String(q ?? "").toLowerCase().replace(/[^a-z0-9\s-]/g, " ").split(/[\s-]+/).map((t) => t.trim()).filter((t) => t.length > 1 && !AWARD_STOP.has(t)).slice(0, max);
}
// Theme words are rank signals, not just match tokens: a "dark …" query
// boosts dark-tagged sites even when no title literally says "dark".
export function awardThemeHint(q) {
  const t = String(q ?? "").toLowerCase();
  const dark = /\bdark\b|\bmidnight\b|\bnoir\b|\bblack\b|\bmoody\b|\bcinematic\b/.test(t);
  const light = /\blight\b|\bbright\b|\bairy\b|\bwhite\b|\bpastel\b/.test(t);
  if (dark && !light) return "dark";
  if (light && !dark) return "light";
  return null;
}
// Design-vocabulary aliases: "glassy" should find glassmorphism-tagged sites,
// "3d" should find webgl/three.js ones. Aliases only ADD candidates — the
// reason string always names the original query word, never the alias.
const AWARD_ALIASES = {
  glassy: ["glass", "glassmorphism"], glass: ["glassmorphism"], neon: ["glow", "fluorescent"],
  "3d": ["webgl", "three", "threejs", "3-d"], minimal: ["minimalist", "minimalism"],
  bold: ["brutalist", "brutalism"], playful: ["fun", "quirky"], luxury: ["luxe", "premium", "elegant"],
  dark: ["black", "noir", "midnight", "moody"], light: ["white", "airy", "bright", "pastel"],
};
export function awardExpandToken(tok) {
  const t = String(tok).toLowerCase();
  return [t, ...(AWARD_ALIASES[t] || [])];
}
export function awardStemLite(tok) {
  let t = String(tok).toLowerCase();
  if (t.length > 5 && t.endsWith("ing")) t = t.slice(0, -3);
  else if (t.length > 4 && t.endsWith("ies")) t = t.slice(0, -3) + "y";
  else if (t.length > 4 && t.endsWith("es") && /(ses|xes|zes|ches|shes)$/.test(t)) t = t.slice(0, -2);
  else if (t.length > 3 && t.endsWith("s")) t = t.slice(0, -1);
  return t;
}
function awardFieldHay(site) {
  return {
    title: String(site.title || "").toLowerCase(),
    tags: (Array.isArray(site.tags) ? site.tags : []).map((t) => String(t).toLowerCase()),
    awards: (Array.isArray(site.awards) ? site.awards : []).map((t) => String(t).toLowerCase()),
    studio: String(site.studio || "").toLowerCase(),
  };
}
export function awardScoreSites(sites, query, { technology, color } = {}) {
  const toks = awardTokens(query).map(awardStemLite);
  const n = Math.max(1, sites.length);
  const df = new Map();
  for (const t of toks) {
    let c = 0;
    for (const s of sites) {
      const h = awardFieldHay(s);
      const hay = (h.title + " " + h.tags.join(" ") + " " + h.studio).toLowerCase();
      if (hay.includes(t)) c++;
    }
    df.set(t, c);
  }
  const scored = (sites || []).map((s) => {
    const h = awardFieldHay(s);
    let score = 0;
    const reasons = [];
    const hint = awardThemeHint(query);
    for (const raw of awardTokens(query)) {
      const variants = awardExpandToken(awardStemLite(raw));
      const idf = Math.log(1 + n / (1 + (df.get(awardStemLite(raw)) || 0)));
      const titleHit = variants.some((v) => h.title.toLowerCase().includes(v));
      const tagHit = variants.some((v) => h.tags.some((g) => g === v || g.startsWith(v) || awardStemLite(g) === v));
      if (titleHit) { score += 3 * idf; reasons.push("title:" + raw); }
      else if (tagHit) { score += 2 * idf; reasons.push("tag:" + raw); }
      else if (variants.some((v) => (h.title + " " + h.tags.join(" ")).toLowerCase().includes(v))) { score += 1 * idf; reasons.push("text:" + raw); }
      else if (h.studio.includes(raw)) { score += 1.2 * idf; reasons.push("studio:" + raw); }
    }
    // Theme-hint boost (dark/light): tag-level signal, labeled as such.
    if (hint && (h.tags.includes(hint) || h.tags.some((g) => (AWARD_ALIASES[hint] || []).includes(g)))) {
      if (reasons.length > 0 || !toks.length) { score += 1.2; reasons.push("theme:" + hint); }
    }
    // Award/filter bonuses are tie-breakers for matched rows only: they must
    // never rescue a zero-token row into a "match" (honest-empty stays honest).
    const matched = reasons.length > 0 || !toks.length;
    if (technology && h.tags.includes(String(technology).toLowerCase()) && matched) { score += 1.5; reasons.push("tech-filter"); }
    if (color && JSON.stringify(s).toLowerCase().includes(String(color).toLowerCase()) && matched) { score += 0.5; reasons.push("color-hint"); }
    if (Array.isArray(s.awards) && s.awards.length && matched) score += 0.3;
    return { site: s, score: Math.round(score * 100) / 100, reasons: [...new Set(reasons)].slice(0, 6) };
  });
  scored.sort((a, b) => (b.score - a.score) || String(a.site.title).localeCompare(String(b.site.title)) || String(a.site.slug).localeCompare(String(b.site.slug)));
  return { tokens: awardTokens(query), scored };
}
export function awardSuggestQueries(query, taxonomy) {
  const toks = awardTokens(query);
  const out = [];
  if (toks.length > 1) out.push(toks.slice(0, Math.min(3, toks.length)).join(" "));
  for (const t of toks.slice(0, 3)) out.push(t);
  const filters = (taxonomy && taxonomy.filters) || [];
  for (const t of toks) {
    const hit = filters.find((f) => f.startsWith(t.slice(0, 4)));
    if (hit && !out.includes(hit)) out.push(hit);
  }
  for (const fb of ["portfolio", "hero", "minimal"]) if (!out.includes(fb) && out.length < 5) out.push(fb);
  return [...new Set(out)].slice(0, 5);
}
export function awardCompactSite(s, scoreInfo) {
  const tags = (s.tags || []).slice(0, 8);
  // try_for: agent-actionable cue derived ONLY from observed tags
  // ("dark hero sections" from tags [dark, hero]) — absent when no tags.
  const tryFor = tags.length ? "use for: " + tags.slice(0, 3).join(" ") + " sections" : null;
  return {
    slug: s.slug, title: s.title,
    sourceUrl: s.sourceUrl || awardSiteUrl(s.slug),
    liveUrl: s.liveUrl || null,
    tags,
    awards: s.awards || [],
    studio: s.studio || null,
    previewUrl: s.thumbnailUrl || (s.thumbnailPath ? awardThumbnailUrl(s.thumbnailPath, 880) : (s.ogImage || null)),
    ...(tryFor ? { try_for: tryFor } : {}),
    ...(scoreInfo ? { relevance: scoreInfo.score, matchReasons: scoreInfo.reasons } : {}),
    evidence: { source: "awwwards", detailPath: s.detailPath || ("/sites/" + s.slug) },
  };
}
export function awardFullSite(s, detail, scoreInfo) {
  const base = awardCompactSite(s, scoreInfo);
  return { ...base, description: (detail && detail.description) || null, palette: (detail && detail.palette) || [], technologies: (detail && detail.technologies) || [], elements: (detail && detail.elements) || [], awardHistory: (detail && detail.awards) || [], score: (detail && detail.score) ?? null, nominee: !!(detail && detail.nominee), retrievedAt: (detail && detail.retrievedAt) || null };
}

// awardSiteIdeas: agent-usable design ideas derived ONLY from observed
// detail fields. Every idea carries status:"suggested" + basis naming the
// evidence — never presented as observed fact. Count contract: 0–6 ideas
// depending on how much evidence the detail holds (1 idea on thin evidence
// is valid, not a failure); null detail yields [].
export function awardSiteIdeas(detail) {
  if (!detail) return [];
  const ideas = [];
  const bands = new Set((detail.palette || []).map((c) => {
    const l = awardLuminance(String(c).toUpperCase());
    return l >= 0.7 ? "light" : l <= 0.3 ? "dark" : "mid";
  }));
  if (bands.has("dark") && !bands.has("light")) ideas.push({ idea: "near-black grounds with one saturated accent; keep body text light and verify 4.5:1", status: "suggested", basis: "observed palette skews dark" });
  if (bands.has("light") && !bands.has("dark")) ideas.push({ idea: "light grounds with dark ink; reserve saturated hues for CTAs and focus rings", status: "suggested", basis: "observed palette skews light" });
  const els = (detail.elements || []).join(" ").toLowerCase();
  if (/hero/.test(els)) ideas.push({ idea: "full-viewport hero with a single primary CTA above the fold", status: "suggested", basis: "observed element: hero" });
  if (/pricing|faq/.test(els)) ideas.push({ idea: "comparison table for pricing, accordion for faq — one pattern per section", status: "suggested", basis: "observed elements" });
  if (/testimonial|review/.test(els)) ideas.push({ idea: "social proof as a logo strip plus 2–3 short quotes, not a carousel", status: "suggested", basis: "observed elements" });
  const techs = (detail.technologies || []).join(" ").toLowerCase();
  if (/gsap|scrolltrigger/.test(techs)) ideas.push({ idea: "scroll reveals under 500ms with scrub only on pinned storytelling", status: "suggested", basis: "observed technology: gsap" });
  if (/webgl|three/.test(techs)) ideas.push({ idea: "keep WebGL to one hero canvas with a static-image fallback and reduced-motion off-switch", status: "suggested", basis: "observed technology: webgl" });
  return ideas.slice(0, 6);
}

// ---- Technology families + comparison ----
// Technology families for compare: "WebGL" and "Three.js" are the same stack
// choice spelled differently. Canonicalization applies ONLY to the family
// overlap signal — per-site raw values stay verbatim.
const AWARD_TECH_FAMILIES = [
  { family: "webgl", members: ["webgl", "three", "three.js", "threejs", "babylon", "pixi", "glsl", "shader"] },
  { family: "gsap", members: ["gsap", "greensock", "scrolltrigger"] },
  { family: "lenis", members: ["lenis", "studio-freight"] },
  { family: "react", members: ["react", "next", "next.js", "gatsby"] },
  { family: "tailwind", members: ["tailwind", "tailwindcss"] },
];
export function awardTechFamily(tech) {
  const t = String(tech || "").toLowerCase().trim();
  for (const f of AWARD_TECH_FAMILIES) if (f.family === t || f.members.includes(t)) return f.family;
  return t;
}
export function awardCompareSites(entries) {
  // entries: [{ slug, detail|null, motion|null }]
  const usable = entries.filter((e) => e.detail);
  const tech = awardFreq(usable.map((e) => ({ slug: e.slug, values: e.detail.technologies || [] })));
  const techFamilies = awardFreq(usable.map((e) => ({ slug: e.slug, values: (e.detail.technologies || []).map(awardTechFamily) })));
  const elements = awardFreq(usable.map((e) => ({ slug: e.slug, values: e.detail.elements || [] })));
  const palette = awardFreq(usable.map((e) => ({ slug: e.slug, values: e.detail.palette || [] })));
  // Fuzzy element overlap: "Hero Section" and "hero banner" share the keyword
  // hero even when full strings differ — reported as keyword overlap, and the
  // exact strings stay visible per site so nothing is overstated.
  const elemKeywords = awardFreq(usable.map((e) => {
    const words = new Set();
    for (const el of (e.detail.elements || [])) for (const w of String(el).toLowerCase().split(/[^a-z0-9]+/)) if (w.length > 3) words.add(w);
    return { slug: e.slug, values: [...words] };
  }));
  const bandOf = (hex) => (awardLuminance(String(hex).toUpperCase()) >= 0.7 ? "light" : awardLuminance(String(hex).toUpperCase()) <= 0.3 ? "dark" : "mid");
  const bands = usable.map((e) => ({ slug: e.slug, bands: [...new Set((e.detail.palette || []).map(bandOf))] }));
  const bandVotes = {};
  for (const b of bands) for (const x of b.bands) bandVotes[x] = (bandVotes[x] || 0) + 1;
  const direction = [];
  const topBand = Object.entries(bandVotes).sort((a, b) => b[1] - a[1])[0];
  if (topBand && topBand[1] >= 2) direction.push("all refs skew " + topBand[0] + " — keep that value range for backgrounds");
  const sharedTech = tech.filter((t) => t.frequency >= 2);
  const sharedTechFamilies = techFamilies.filter((t) => t.frequency >= 2);
  if (sharedTech.length) direction.push("shared stack (" + sharedTech.slice(0, 3).map((t) => t.value).join(", ") + ") — safe default for the build");
  else if (sharedTechFamilies.length) direction.push("shared stack family (" + sharedTechFamilies.slice(0, 3).map((t) => t.value).join(", ") + ") — same capability, different spelling — safe default for the build");
  const per = entries.map((e) => ({
    slug: e.slug,
    title: (e.detail && e.detail.title) || e.slug,
    sourceUrl: (e.detail && e.detail.sourceUrl) || awardSiteUrl(e.slug),
    palette: (e.detail && e.detail.palette) || [],
    luminanceBands: (e.detail && [...new Set((e.detail.palette || []).map(bandOf))]) || [],
    technologies: (e.detail && e.detail.technologies) || [],
    technologiesInferred: !!(e.detail && e.detail.technologiesInferred),
    elements: (e.detail && e.detail.elements) || [],
    awards: (e.detail && e.detail.awards) || [],
    score: (e.detail && e.detail.score) ?? null,
    motion: e.motion ? { libs: e.motion.stack.libs, scrollModel: e.motion.stack.scrollModel } : null,
    gaps: [...(e.detail ? [] : ["detail unavailable"]), ...(e.motion ? [] : ["motion not recorded"])],
  }));
  return { per, sharedTech, sharedTechFamilies, sharedElements: elements.filter((t) => t.frequency >= 2), sharedElementKeywords: elemKeywords.filter((t) => t.frequency >= 2), sharedPalette: palette.filter((t) => t.frequency >= 2), sharedBands: bands, directionHints: direction };
}
