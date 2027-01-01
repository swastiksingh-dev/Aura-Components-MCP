// Module: awards-blueprint — pure design-brief builder (Markdown + versioned
// JSON spec) from observed reference evidence and catalogue matches.
// Depends only on awards-core.
import { awardBad, awardFreq, awardLuminance, AWARD_SECTIONS } from './awards-core.mjs';

// ---- Design-brief builder (pure): observed facts vs patterns vs proposals ----
export const AWARD_BLUEPRINT_VERSION = 2;

export function awardBuildBlueprint({ goal, refs, details, auraMatches, referenceReport = null, structureNotes, motionNotes, motionRecorded = false, constraints = [], technology = null, visualDirection = null, responsive = null, requestedPalette = [], gaps: extraGaps = [] }) {
  if (!goal || !String(goal).trim()) throw awardBad("goal is required");
  const report = Array.isArray(referenceReport) ? referenceReport : null;
  const usable = (details || []).filter((d) => d && d.detail);
  const threshold = usable.length === 2 ? 2 : usable.length >= 3 ? Math.ceil(usable.length / 2) : Infinity;
  const tech = awardFreq(usable.map((d) => ({ slug: d.slug, values: d.detail.technologies || [] })));
  const elements = awardFreq(usable.map((d) => ({ slug: d.slug, values: d.detail.elements || [] })));
  const paletteRaw = awardFreq(usable.map((d) => ({ slug: d.slug, values: (d.detail.palette || []).map((c) => String(c).toUpperCase()) })));
  const palette = paletteRaw.map((p) => ({ ...p, luminanceBand: awardLuminance(p.value) >= 0.7 ? "light" : awardLuminance(p.value) <= 0.3 ? "dark" : "mid" }));  const tagged = [...tech.map((s) => ({ ...s, kind: "technology" })), ...elements.map((s) => ({ ...s, kind: "element" })), ...palette.map((s) => ({ ...s, kind: "palette" }))];
  const shared = tagged.filter((s) => s.frequency >= threshold).sort((a, b) => (b.frequency - a.frequency) || a.value.localeCompare(b.value));
  const outliers = usable.length >= 2 ? tagged.filter((s) => s.frequency === 1).sort((a, b) => a.value.localeCompare(b.value)).slice(0, 12) : [];
  const gaps = [];
  if (!report) {
    for (const r of (refs || [])) {
      const hit = usable.find((d) => d.slug === r);
      if (!hit) gaps.push(r + ": reference detail unavailable (upstream fetch failed or slug unknown)");
    }
  }
  for (const g of (extraGaps || [])) if (!gaps.includes(g)) gaps.push(g);
  if (!usable.length) gaps.push("no reference details available; brief is goal-only and low confidence");
  const sections = AWARD_SECTIONS;
  const lines = [];
  lines.push("# Design brief — " + String(goal).slice(0, 120));
  lines.push("");
  lines.push("_Goal:_ " + goal);
  if (technology) lines.push("_Stack:_ " + technology);
  if (visualDirection) lines.push("_Direction:_ " + visualDirection);
  if (responsive) lines.push("_Responsive:_ " + responsive);
  lines.push("");
  lines.push("## References (evidence)");
  if (report) {
    for (const r of report) {
      if (r.kind === "aura_component") {
        const ok = r.status === "resolved-catalog";
        const url = r.pageUrl || r.sourceUrl || null;
        lines.push("- " + (ok ? "Aura component `" + r.componentId + "` — " + (r.componentTitle || r.componentId) : "`" + r.input + "` — unresolved Aura reference") + (ok && url ? " — " + url : "") + (ok ? "" : (r.note ? " (" + r.note + ")" : "")));
      } else {
        const d = (details || []).find((x) => x.slug === r.slug);
        const t = d && d.detail;
        const url = r.sourceUrl || (t && t.sourceUrl) || null;
        lines.push("- `" + r.slug + "` — " + ((t && t.title) || r.slug) + (url ? " — " + url : "") + (t ? "" : " (detail " + (r.status === "cached-summary" ? "cached summary" : "unavailable") + ")"));
      }
    }
  } else {
    for (const d of (details || [])) {
      const t = d.detail;
      lines.push("- `" + d.slug + "` — " + ((t && t.title) || d.slug) + ((t && t.sourceUrl) ? " — " + t.sourceUrl : "") + (t ? "" : " (detail unavailable)"));
    }
  }
  lines.push("");
  lines.push("## Direction");
  lines.push(shared.length ? "Build on what " + shared.length + " shared signals agree on; treat the outliers below as one-site flavor, not rules." : "No cross-reference consensus; follow the goal and the strongest single reference, and mark choices as proposed.");
  if (shared.length) { lines.push(""); lines.push("### Shared patterns (observed)"); for (const s of shared.slice(0, 12)) lines.push("- " + s.kind + " `" + s.value + "` — " + s.frequency + "/" + usable.length + " refs (" + s.sourceSlugs.join(", ") + ")"); }
  if (outliers.length) { lines.push(""); lines.push("### One-site details (do not generalize)"); for (const s of outliers.slice(0, 8)) lines.push("- " + s.kind + " `" + s.value + "` — only in " + s.sourceSlugs.join(", ")); }
  if (palette.length) { lines.push(""); lines.push("### Palette evidence"); for (const p of palette.slice(0, 8)) lines.push("- `" + p.value + "` (" + p.luminanceBand + ") — " + p.frequency + "/" + usable.length + " refs"); }
  let tokenGround = null, tokenInk = null, tokenAccents = [];
  if (requestedPalette.length) {
    lines.push("");
    lines.push("### Requested palette (proposed, not observed)");
    lines.push("Named in your goal/direction — apply as CSS tokens; verify contrast before shipping:");
    for (const c of requestedPalette) lines.push("- `" + c + "` (" + (awardLuminance(c) >= 0.7 ? "light" : awardLuminance(c) <= 0.3 ? "dark" : "mid") + ", proposed)");
    const observedBands = [...new Set(palette.map((p) => p.luminanceBand))];
    if (observedBands.length) lines.push("- Refs skew " + observedBands.join("/") + "; keep their layout rhythm, recolor to the proposed tokens above.");
    // Paste-ready starter: darkest requested hex = ground, lightest = text,
    // the rest = accents — all labeled proposed, contrast to be verified.
    const lum = requestedPalette.map((c) => ({ c, l: awardLuminance(c) })).sort((a, b) => a.l - b.l);
    let ground = lum[0].c, ink = lum[lum.length - 1].c, inkDefaulted = false;
    if (lum.length === 1) { ink = lum[0].l <= 0.3 ? "#F5F5F5" : "#111318"; inkDefaulted = true; }
    tokenGround = ground; tokenInk = ink; tokenAccents = lum.slice(1, -1).map((x) => x.c);
    const accents = lum.slice(1, -1).map((x) => x.c);
    lines.push("");
    lines.push("```css");
    lines.push("/* proposed tokens — paste into styles/tokens.css first */");
    lines.push(":root {");
    lines.push("  --aw-ground: " + ground + "; --aw-ink: " + ink + ";" + (inkDefaulted ? " /* ink defaulted for contrast — verify */" : ""));
    for (let i = 0; i < tokenAccents.length; i++) lines.push("  --aw-accent-" + (i + 1) + ": " + tokenAccents[i] + ";");
    lines.push("  --aw-glass: color-mix(in srgb, var(--aw-ink) 8%, transparent);");
    lines.push("}");
    lines.push("```");
  }
  lines.push("");
  lines.push("## Aura matches (free-only, real catalogue rows)");
  const matches = (auraMatches && auraMatches.length ? auraMatches : []);
  if (!matches.length) lines.push("- Catalogue lookup unavailable or matched nothing — proceed with tokens only; do not invent component IDs.");
  for (const m of matches.slice(0, 10)) lines.push("- [" + m.section + "] `" + m.componentTitle + "` (" + m.componentId + ") — " + m.pageUrl + " — " + m.why + (m.matchEvidence && m.matchEvidence.fallback ? " (via fallback " + m.matchEvidence.fallback + " — verify the fit before pasting)" : "") + (m.editorial ? " [editorial pick]" : ""));
  lines.push("");
  lines.push("## Sections (proposed order)");
  sections.forEach((s, i) => lines.push((i + 1) + ". " + s));
  lines.push("");
  lines.push("## Motion guidance (evidence-backed only)");
  lines.push(motionNotes || "No recorded motion for these refs; keep entrances <500ms, honor prefers-reduced-motion, add scroll reveals only if a study supports them.");
  if (structureNotes) lines.push("");
  if (structureNotes) lines.push("## Structure evidence");
  if (structureNotes) lines.push(structureNotes);
  lines.push("");
  lines.push("## Accessibility & performance");
  lines.push("- Keyboard: all interactive sections reachable; visible focus; no hover-only content.");
  lines.push("- Contrast: verify palette pairs at 4.5:1 before shipping.");
  lines.push("- Reduced motion: disable/parallax-off under prefers-reduced-motion; content stays readable without JS.");
  lines.push("- Performance: prefer system/Aura assets; lazy-load below-fold media; keep animation <500ms.");
  if (constraints.length) { lines.push(""); lines.push("## Constraints"); for (const c of constraints) lines.push("- Honor constraint: " + c); }
  lines.push("");
  lines.push("## Checklist");
  lines.push("- [ ] Tokens first (palette/type/spacing as CSS vars)");
  lines.push("- [ ] Sections in the order above, responsive at 390/768/1024+");
  lines.push("- [ ] Aura components pasted per match list, CSS scoped");
  lines.push("- [ ] Motion only from evidence; reduced-motion path tested");
  lines.push("- [ ] Contrast + keyboard pass; no copied third-party source");
  lines.push("");
  lines.push("## Evidence gaps");
  if (gaps.length) { for (const g of gaps) lines.push("- " + g); }
  else lines.push("- None material: refs, motion/structure evidence as cited above, catalogue matches listed.");
  // Evidence-scored confidence: base from usable ref count, +1 per
  // independent axis actually present (matched sections, RECORDED motion,
  // measured structure, fully-parsed tech). Static markup cues describe the
  // page source, not observed runtime behavior, so they never add a point.
  // Thin evidence stays low; rich evidence may reach high — same honesty,
  // both directions.
  const why = [];
  let points = Math.min(usable.length, 3);
  why.push(usable.length + " usable ref" + (usable.length === 1 ? "" : "s"));
  const sectionHits = matches.filter((m) => m.section !== "tokens" && !m.editorial && !m.explicitReference).length;
  if (sectionHits >= 4) { points++; why.push(sectionHits + " catalogue sections matched"); }
  if (motionRecorded) { points++; why.push("recorded motion evidence"); }
  if (structureNotes && structureNotes.includes("(live-dom)")) { points++; why.push("measured structure"); }
  if (usable.length >= 2 && usable.every((d) => (d.detail.technologies || []).length && !d.detail.technologiesInferred)) { points++; why.push("fully-parsed technologies (not inferred)"); }
  const confidence = points <= 1 ? "low" : points <= 3 ? "low-medium" : points === 4 ? "medium" : "high";
  const specRefs = report
    ? report.map((r) => {
      if (r.kind === "aura_component") {
        return { kind: "aura_component", input: r.input, componentId: r.componentId ?? null, title: r.componentTitle ?? null, pageUrl: r.pageUrl ?? r.sourceUrl ?? null, status: r.status, motionStatic: "none" };
      }
      const hit = (details || []).find((d) => d.slug === r.slug);
      const st = hit && hit.motion_static ? hit.motion_static.status : "none";
      return { kind: "awwwards", slug: r.slug, sourceUrl: r.sourceUrl ?? null, status: r.status, motionStatic: st };
    })
    : (refs || []).map((slug) => {
      const hit = (details || []).find((d) => d.slug === slug);
      const st = hit && hit.motion_static ? hit.motion_static.status : "none";
      return { slug, sourceUrl: (hit && hit.detail && hit.detail.sourceUrl) || null, motionStatic: st };
    });
  const spec = {
    version: AWARD_BLUEPRINT_VERSION, goal,
    refs: specRefs,
    sharedPatterns: shared, outliers: outliers.slice(0, 12), palette,
    requestedPalette: requestedPalette.map((c) => ({ value: c, status: "proposed" })),
    tokens_css: requestedPalette.length ? (":root{--aw-ground:" + tokenGround + ";--aw-ink:" + tokenInk + ";" + tokenAccents.map((c, i) => "--aw-accent-" + (i + 1) + ":" + c).join(";") + ";}") : "",
    auraMatches: matches.slice(0, 10),
    sections, constraints,
    confidence, confidenceWhy: why,
    gaps,
  };
  return { markdown: lines.join("\n"), spec };
}
