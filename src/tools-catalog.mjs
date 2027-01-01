// Module: tools-catalog ? catalogue browsing, install and scaffold handlers.
import { textResult } from './protocol.mjs';
import { installGuide, tokenHints, buildPrompt, docsStampFor, combineScaffold } from './guide.mjs';
import { bad, str, num, bool, sort, theme, cat, normRefs } from './tool-validation.mjs';
import { resolveAuraReference } from './reference-resolve.mjs';
function skillFrontmatter(content) {
  const text = String(content || "");
  const match = text.match(/^---\s*\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/);
  if (!match) return { valid: null, missing: [], frontmatter: "unknown" };
  const frontmatter = match ? match[1] : "";
  const lines = frontmatter.split(/\r?\n/);
  const has = (key) => {
    const index = lines.findIndex((line) => new RegExp("^" + key + "\\s*:").test(line));
    if (index < 0) return false;
    let value = lines[index].slice(lines[index].indexOf(":") + 1).trim();
    if (!value || value.startsWith("#")) return false;
    if (/^[|>][+-]?$/.test(value)) {
      return lines.slice(index + 1).some((line) => /^\s+\S/.test(line) && !/^\s+#/.test(line));
    }
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1).trim();
    } else {
      value = value.replace(/\s+#.*$/, "").trim();
    }
    return value.length > 0;
  };
  const missing = ["name", "description"].filter((key) => !has(key));
  return { valid: missing.length === 0, missing, frontmatter: "present" };
}
async function resolveBundleRefs(catalog, kind, refs, max, opts, expectedKind, tool) {
  const valid = [];
  const errors = new Map();
  for (const raw of refs) {
    try {
      const value = resolveAuraReference(raw, expectedKind, { tool }).value;
      if (!valid.includes(value)) valid.push(value);
    } catch (e) {
      errors.set(String(raw), String((e && e.message) || e).slice(0, 160));
    }
  }
  const results = valid.length ? await catalog.bundleItems(kind, valid, max, opts) : [];
  const byId = new Map();
  results.forEach((r, i) => {
    const key = r && r.id !== undefined ? String(r.id) : valid[i];
    if (key !== undefined) byId.set(String(key), r);
  });
  const out = [];
  const seen = new Set();
  for (const raw of refs) {
    const key = String(raw);
    if (seen.has(key)) continue;
    seen.add(key);
    if (errors.has(key)) { out.push({ ok: false, id: raw, error: errors.get(key) }); continue; }
    const value = resolveAuraReference(raw, expectedKind, { tool }).value;
    const found = byId.get(String(value));
    if (found) out.push({ ...found, id: raw });
  }
  return out;
}
function diffFacts(item) {
  const facets = item.facets || {};
  const code = typeof item.code === "string" ? item.code : "";
  const tags = Array.isArray(item.tags) ? item.tags : [];
  const structureTags = tags.filter((t) => /hero|nav|header|footer|pricing|feature|testimonial|form|card/i.test(String(t)));
  const dependencies = [];
  if (facets.needsTailwind === true) dependencies.push("tailwindcss");
  if (facets.needsIcons === true) dependencies.push("iconify-icon");
  const sourceComplete = typeof item.code === "string" && item.code_info?.truncated === false;
  const markupStructure = sourceComplete ? [...code.matchAll(/<(header|nav|main|section|footer|form)\b/gi)].map((m) => m[1].toLowerCase()).filter((v, i, a) => a.indexOf(v) === i) : [];
  const structure = structureTags.length ? structureTags : (markupStructure.length ? markupStructure : "unknown");
  return {
    id: item.id ?? null, slug: item.slug ?? null, title: item.title ?? null, category: item.category ?? tags[0] ?? "unknown",
    theme: facets.theme ?? "unknown", dependencies: typeof facets.needsTailwind === "boolean" || typeof facets.needsIcons === "boolean" ? dependencies : "unknown", fonts: Array.isArray(facets.fonts) && facets.fonts.length ? facets.fonts : "unknown",
    structure: structure.length ? structure : "unknown",
    structure_source: structureTags.length ? "catalogue_tags" : (markupStructure.length ? "complete_component_markup" : "unknown"),
    source_quality: item.code_chars ? { source: "Aura catalogue", code_chars: item.code_chars } : "unknown",
    compatibility: "unknown", page_url: item.page_url ?? null,
  };
}
export function catalogHandlers({ catalog, versionNote }) {
  return {
    aura_status: async () => {
      const [status, update] = await Promise.all([catalog.getStatus(), versionNote()]);
      return textResult(update ? { ...status, update } : status);
    },
    aura_search_components: async (a) => { a = a || {}; return textResult(await catalog.searchCatalog('components', {
      query: str(a.query, 'query'), tag: cat(a.category), freeOnly: true, theme: theme(a.theme),
      negative_theme: a.negative_theme === undefined ? undefined : theme(a.negative_theme),
      min_views: num(a.min_views, 'min_views'),
      sort: sort(a.sort), limit: num(a.limit, 'limit'), offset: num(a.offset, 'offset'),
      slim: a.slim === undefined ? undefined : bool(a.slim, 'slim'),
      exact_match: a.exact_match === undefined ? undefined : bool(a.exact_match, 'exact_match'),
    })); },
    aura_get_component: async (a) => { a = a || {}; const rawRef = a.id !== undefined ? a.id : a.slug;
      if (rawRef === undefined || (typeof rawRef !== 'string' && typeof rawRef !== 'number')) bad('provide id (number), slug (string) or an Aura component URL');
      const id = resolveAuraReference(rawRef, 'aura_component', { tool: 'aura_get_component' }).value;
      const full = a.full === undefined ? undefined : bool(a.full, 'full');
      const got = await catalog.getItem('components', id, full === true ? { full: true } : { chunk: a.chunk === undefined ? 0 : num(a.chunk, 'chunk') });
      const item = { ...got.item };
      if (full !== true && a.chunk === undefined) delete item.code;
      return textResult({ summary: "Component detail", ...got, item, metadata_only: full !== true && a.chunk === undefined, retrieval: full ? "source returned up to the configured code chunk cap; use chunk to continue if code_info.truncated" : "use chunk for source or full:true for the first bounded source chunk" }); },
    aura_search_skills: async (a) => { a = a || {}; const r = await catalog.searchCatalog('skills', {
      query: str(a.query, 'query'), sort: sort(a.sort), limit: num(a.limit, 'limit'), offset: num(a.offset, 'offset'),
      slim: a.slim === undefined ? undefined : bool(a.slim, 'slim'),
      exact_match: a.exact_match === undefined ? undefined : bool(a.exact_match, 'exact_match'),
    });
      r.items = (r.items || []).map((it) => {
        const validation = skillFrontmatter(it.content_snippet || it.content_excerpt || "");
        return { ...it, loadable: validation.valid, skill_validation: validation };
      });
      return textResult(r); },
    aura_get_skill: async (a) => { a = a || {}; if (typeof a.id !== 'string' || !a.id) bad('id (string) is required');
      const id = resolveAuraReference(a.id, 'aura_skill', { tool: 'aura_get_skill' }).value;
      if (a.full !== undefined) bool(a.full, 'full');
      const got = await catalog.getItem('skills', id, a.full === true ? { full: true } : { chunk: a.chunk === undefined ? 0 : num(a.chunk, 'chunk') });
      const item = { ...got.item, skill_validation: skillFrontmatter(got.item.content || "") };
      if (a.full !== true && a.chunk === undefined) { item.content_excerpt = String(item.content || "").slice(0, 300); delete item.content; }
      return textResult({ summary: "Skill detail", ...got, item, metadata_only: a.full !== true && a.chunk === undefined, retrieval: a.full ? "content returned up to the configured content chunk cap; use chunk to continue if content_info.truncated" : "use chunk for content or full:true for the first bounded content chunk" }); },
    aura_search_assets: async (a) => { a = a || {}; const co = a.commercial_ok === undefined ? undefined : bool(a.commercial_ok, 'commercial_ok');
      const r = await catalog.searchCatalog('assets', { query: str(a.query, 'query'), mediaType: a.mediaType === undefined ? undefined : (a.mediaType === 'image' || a.mediaType === 'video' ? a.mediaType : bad('mediaType must be image|video')), freeOnly: true, sort: sort(a.sort), limit: num(a.limit, 'limit'), offset: num(a.offset, 'offset'), slim: a.slim === undefined ? undefined : bool(a.slim, 'slim'), exact_match: a.exact_match === undefined ? undefined : bool(a.exact_match, 'exact_match') });
      // Gap 5: commercial_ok filter (all-rights-reserved per Aura Terms S4).
      // commercial_ok:true returns [] with explanation, never silence.
      if (co === true) return textResult({ ...r, items: [], commercial_ok: false, commercial_note: 'All Aura catalogue assets are all-rights-reserved per Aura Terms S4. Preview/personal use via page_url; commercial reuse needs Aura permission.' });
      return textResult(r); },
    aura_search_design_systems: async (a) => { a = a || {}; return textResult(await catalog.searchCatalog('design_systems', {
      query: str(a.query, 'query'), sort: sort(a.sort), limit: num(a.limit, 'limit'), offset: num(a.offset, 'offset'),
      slim: a.slim === undefined ? undefined : bool(a.slim, 'slim'),
      exact_match: a.exact_match === undefined ? undefined : bool(a.exact_match, 'exact_match'),
    })); },
    aura_get_design_system: async (a) => { a = a || {}; const rawRef = a.id !== undefined ? a.id : a.slug;
      if (typeof rawRef !== 'string' || !rawRef) bad('provide id, slug or an Aura design-system URL (string)');
      const id = resolveAuraReference(rawRef, 'aura_design_system', { tool: 'aura_get_design_system' }).value;
      if (a.full !== undefined) bool(a.full, 'full');
      const got = await catalog.getItem('design_systems', id, a.full === true ? { full: true } : { chunk: a.chunk === undefined ? 0 : num(a.chunk, 'chunk') });
      const item = { ...got.item };
      if (a.full !== true && a.chunk === undefined) { delete item.content; delete item.preview_html; }
      return textResult({ summary: "Design system detail", ...got, item, metadata_only: a.full !== true && a.chunk === undefined, retrieval: a.full ? "bodies returned up to configured per-field chunk caps; use chunk to continue where *_info.truncated" : "use chunk for content/preview or full:true for the first bounded chunks" }); },
    aura_search_all: async (a) => { a = a || {}; const query = str(a.query, 'query'), limit = num(a.limit, 'limit') || 5;
      const slim = a.slim === undefined ? undefined : bool(a.slim, 'slim');
      const themeV = a.theme === undefined ? undefined : theme(a.theme);
      const negV = a.negative_theme === undefined ? undefined : theme(a.negative_theme);
      const minV = num(a.min_views, 'min_views');
      const exactV = a.exact_match === undefined ? undefined : bool(a.exact_match, 'exact_match');
      const r = await Promise.all([
        catalog.searchCatalog('components', { query, freeOnly: true, limit, slim, theme: themeV, negative_theme: negV, min_views: minV, exact_match: exactV }),
        catalog.searchCatalog('skills', { query, limit, slim, min_views: minV, exact_match: exactV }),
        catalog.searchCatalog('assets', { query, freeOnly: true, limit, slim, min_views: minV, exact_match: exactV }),
        catalog.searchCatalog('design_systems', { query, limit, slim, min_views: minV, exact_match: exactV }),
      ]);
      return textResult({ query: query || null, components: r[0], skills: r[1], assets: r[2], design_systems: r[3] }); },
    aura_recommend: async (a) => { a = a || {}; if (typeof a.goal !== 'string' || !a.goal.trim()) bad('goal (string) is required');
      // Gap 1: recommend hard-filters theme (not just reranks) — starter kits must not
      // mix light rows into a dark ask. min_views gates noise; both are explicit params.
      const themeV = a.theme === undefined ? undefined : theme(a.theme);
      const negative_themeV = a.negative_theme === undefined ? undefined : theme(a.negative_theme);
      const min_views = num(a.min_views, 'min_views');
      const slim = a.slim === undefined ? undefined : bool(a.slim, 'slim');
      const r = await Promise.all([
        catalog.searchCatalog('components', { query: a.goal, freeOnly: true, limit: 3, theme: themeV, negative_theme: negative_themeV, min_views, slim }),
        catalog.searchCatalog('skills', { query: a.goal, limit: 3, slim }),
        catalog.searchCatalog('assets', { query: a.goal, freeOnly: true, limit: 3, slim }),
        catalog.searchCatalog('design_systems', { query: a.goal, limit: 3, slim }),
      ]);
      // P0 auto-retry (bounded: max 1 retry + 1 picks call, no loops): an honest-empty
      // components surface (no_match) retries once via suggested_queries[0] with the
      // same filters, then falls back to human-grade editorial picks so the kit fills.
      if (r[0] && r[0].no_match === true && (!Array.isArray(r[0].items) || !r[0].items.length)) {
        const sq = Array.isArray(r[0].suggested_queries) ? r[0].suggested_queries.filter((q) => typeof q === 'string' && q.trim()) : [];
        let filled = false;
        if (sq.length) {
          try {
            const retry = await catalog.searchCatalog('components', { query: sq[0], freeOnly: true, limit: 3, theme: themeV, negative_theme: negative_themeV, min_views, slim });
            if (retry && Array.isArray(retry.items) && retry.items.length) {
              retry.retried = true;
              retry.retried_from = sq[0];
              r[0] = retry;
              filled = true;
            }
          } catch { /* keep the original honest-empty */ }
        }
        if (!filled && (!Array.isArray(r[0].items) || !r[0].items.length)) {
          try {
            const picks = typeof catalog.editorialPicks === 'function' ? await catalog.editorialPicks(3) : [];
            if (Array.isArray(picks) && picks.length) {
              r[0] = { kind: 'components', total: picks.length, items: picks, editorial_fallback: true, editorial_note: 'Goal matched nothing — showing human-grade free picks instead.' };
            }
          } catch { /* keep the original honest-empty */ }
        }
      }
      r[0].items = (r[0].items || []).slice(0, 3);
      const pick = (x) => ((x && x.items) || []).slice(0, 3).map((i) => ({ title: i.title, page_url: i.page_url }));
      return textResult({ goal: a.goal, freeOnly: true,
        rationale: 'Top 3 free catalogue hits per surface, ranked by Aura views. Open the page_url previews, then fetch full source or content for finalists.',
        commercial_note: 'Assets (and component art) are all-rights-reserved per Aura Terms §4: fine to prototype, get Aura permission before commercial ship.',
        components: r[0], skills: r[1], assets: r[2], design_systems: r[3],
        starter_kit: { components: pick(r[0]), skills: pick(r[1]), assets: pick(r[2]), design_systems: pick(r[3]) } }); },
    aura_install_component: async (a) => { a = a || {}; const rawRef = a.id !== undefined ? a.id : a.slug;
      if (rawRef === undefined || (typeof rawRef !== 'string' && typeof rawRef !== 'number')) bad('provide id (number), slug (string) or an Aura component URL');
      const id = resolveAuraReference(rawRef, 'aura_component', { tool: 'aura_install_component' }).value;
      const got = await catalog.getItem('components', id);
      // Pro refusal enforced centrally in catalog.getItem (fail-closed).
      const compInstall = installGuide('components', got.item);
      return textResult({ item: got.item, install: compInstall, docs_stamp: docsStampFor(compInstall.deps) }); },
    aura_install_skill: async (a) => { a = a || {}; if (typeof a.id !== 'string' || !a.id) bad('id (string) is required');
      const id = resolveAuraReference(a.id, 'aura_skill', { tool: 'aura_install_skill' }).value;
      const got = await catalog.getItem('skills', id);
      return textResult({ item: got.item, install: installGuide('skills', got.item), docs_stamp: { status: 'unchecked', needs_check: ['SKILL.md is a vendored snapshot — re-check source_url for updates'], note: 'No library pins in skill installs.' } }); },
    aura_use_design_system: async (a) => { a = a || {}; const rawRef = a.id !== undefined ? a.id : a.slug;
      if (typeof rawRef !== 'string' || !rawRef) bad('provide id, slug or an Aura design-system URL (string)');
      const id = resolveAuraReference(rawRef, 'aura_design_system', { tool: 'aura_use_design_system' }).value;
      const got = await catalog.getItem('design_systems', id);
      const dsInstall = installGuide('design_systems', got.item);
      return textResult({ item: got.item, install: dsInstall, tokens: tokenHints(got.item.content || '', got.item.preview_html || ''), docs_stamp: docsStampFor(dsInstall.deps) }); },
    aura_categories: async () => { const cats = await catalog.categoryCounts();
      const s = (cats || []).reduce((n, c) => n + (typeof c.free === 'number' ? c.free : 0), 0);
      return textResult({ categories: cats, overlap_note: 'Counts overlap: components carry multiple tags, so per-category free counts sum to ' + s + ' (> 2495 free total). They triage depth, not a partition.' }); },
    aura_prompt: async (a) => { a = a || {}; return textResult(buildPrompt({ goal: typeof a.goal === 'string' ? a.goal : undefined, theme: a.theme, surfaces: a.surfaces, system: a.system, answers: a.answers })); },
    aura_diff: async (a) => { a = a || {};
      const refs = normRefs(a.components, 'components');
      if (!refs || refs.length < 2 || refs.length > 4) bad('components must contain 2-4 id/slug references');
      const results = await resolveBundleRefs(catalog, 'components', refs, 4, {}, 'aura_component', 'aura_diff');
      return textResult({ summary: "Known-fact comparison of " + results.filter((r) => r.ok).length + " free components", goal: str(a.goal, 'goal') || null, items: results.map((r) => r.ok ? { ok: true, ...diffFacts(r.item) } : r), limitations: { bundle_size: "unknown", runtime_performance: "unknown", visual_quality: "unknown", compatibility: "unknown unless present in source metadata" } }); },
    aura_bundle: async (a) => { a = a || {}; const ids = normRefs(a.ids, 'ids') || normRefs(a.slugs, 'slugs');
      if (!ids || !ids.length) bad('provide ids (array of 1-8 numbers/strings) or slugs (array of strings)');
      const full = a.full === undefined ? false : bool(a.full, 'full');
      const results = await resolveBundleRefs(catalog, 'components', ids, 8, { full }, 'aura_component', 'aura_bundle');
      const sourceTruncated = full && results.some((r) => r.ok && r.item?.code_info?.truncated === true);
      return textResult({ summary: results.length + " component record(s)", kind: 'components', results, truncated: sourceTruncated, next_cursor: null, retrieval: full ? "source included up to per-component chunk caps; when truncated is true, inspect code_info and call aura_get_component with chunk to continue" : "metadata only; call aura_get_component with chunk or full:true for source" }); },
    aura_related: async (a) => { a = a || {}; const k = a.kind;
      if (k !== 'components' && k !== 'skills' && k !== 'design_systems') bad('kind must be components|skills|design_systems');
      const id = a.id; if (typeof id !== 'string' && typeof id !== 'number') bad('id is required');
      const expected = k === 'components' ? 'aura_component' : k === 'skills' ? 'aura_skill' : 'aura_design_system';
      return textResult(await catalog.relatedItems(k, resolveAuraReference(id, expected, { tool: 'aura_related' }).value, 3)); },
    aura_install_asset: async (a) => { a = a || {}; if (typeof a.id !== 'number') bad('id (number) is required');
      const got = await catalog.getItem('assets', a.id);
      const it = got.item; const fx = (it.facets || {});
      return textResult({ item: it, install: { kind: 'assets', title: it.title, page_url: it.page_url, license: fx.license || 'all-rights-reserved (Aura Terms §4)', terms_url: 'https://www.aura.build/terms', download: fx.download || null, preview: fx.preview || null, files: [{ path: 'assets/' + it.id + '-' + String(it.title || 'asset').toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 40) + '.jpg', contains: 'downloaded original' }], steps: ['Check the license on the Aura asset page before commercial use — this server reports unknown, never assumes free-to-sell.', 'Download the download URL into the suggested path.', 'Use the preview URL for <img> srcset while drafting.'] }, docs_stamp: { status: 'unchecked', needs_check: ['license per page_url — terms can change'], note: 'No library pins in asset installs.' } }); },
    aura_bulk_fetch: async (a) => { a = a || {}; const kind = a.kind;
      if (kind !== 'components' && kind !== 'design_systems' && kind !== 'assets') bad('kind must be components|design_systems|assets');
      const ids = normRefs(a.ids, 'ids');
      if (!ids || !ids.length) bad('provide ids (array of 1-8)');
      const results = kind === 'assets'
        ? await catalog.bundleItems(kind, ids)
        : await resolveBundleRefs(catalog, kind, ids, 8, {}, kind === 'components' ? 'aura_component' : 'aura_design_system', 'aura_bulk_fetch');
      return textResult({ kind, results }); },
    aura_scaffold_page: async (a) => { a = a || {}; if (typeof a.goal !== 'string' || !a.goal.trim()) bad('goal (string) is required');
      const sysRef = (typeof a.system === 'string' && a.system) ? resolveAuraReference(a.system, 'aura_design_system', { tool: 'aura_scaffold_page' }).value : null;
      const compRefs = (normRefs(a.components, 'components') || []).map((r) => resolveAuraReference(r, 'aura_component', { tool: 'aura_scaffold_page' }).value);
      const full = a.full === undefined ? false : bool(a.full, 'full');
      const fullOpt = { full };
      const [sys, bundle] = await Promise.all([
        sysRef ? catalog.getItem('design_systems', sysRef, fullOpt).catch(() => null) : catalog.searchCatalog('design_systems', { query: a.goal, limit: 1 }).then((r) => (r.items[0] ? { item: r.items[0] } : null)),
        compRefs.length ? resolveBundleRefs(catalog, 'components', compRefs, 8, fullOpt, 'aura_component', 'aura_scaffold_page').then((rs) => ({ items: rs.filter((x) => x.ok).map((x) => x.item), dropped: rs.filter((x) => !x.ok).length })) : catalog.searchCatalog('components', { query: a.goal, freeOnly: true, limit: 3 }).then((r) => ({ items: r.items, dropped: 0 })),
      ]);
      const comps = bundle.items;
      // Pro guard: explicit-id bundles can name Pro rows — free flows never ship them.
      const freeComps = (comps || []).filter((c) => c && c.premium === false);
      const proFiltered = (comps || []).length - freeComps.length;
      const sysItem = sys && sys.item ? sys.item : null;
      const toks = sysItem ? tokenHints(sysItem.content || '', sysItem.preview_html || '') : { tokens: {}, css: '' };
      const { guides, combined_deps: deps, files } = combineScaffold(sysItem, freeComps);
      const compactSystem = sysItem ? { ...sysItem } : null;
      const compactComponents = freeComps.map((c) => ({ ...c }));
      if (!full) {
        if (compactSystem) { delete compactSystem.content; delete compactSystem.preview_html; }
        for (const c of compactComponents) delete c.code;
      }
      return textResult({ summary: "Page build plan for " + freeComps.length + " free component(s)", goal: a.goal, order: ['1 tokens.css', '2 system preview_html', '3 component markup in listed order'], tokens_css: toks.css || '', tokens_source_truncated: !!(full && sysItem?.content_info?.truncated), system: compactSystem, ...(sysItem ? {} : { system_note: 'no design system matched this goal — tokens.css is empty; fetch one via aura_search_design_systems or proceed with component defaults' }), components: compactComponents, guides, combined_deps: deps, files, docs_stamp: docsStampFor(deps), metadata_only: !full, retrieval: full ? "source included up to per-item chunk caps; check *_info.truncated and use detail chunk retrieval to continue" : "fetch referenced item with aura_get_component/aura_get_design_system for source", ...(bundle.dropped ? { dropped_refs: bundle.dropped, dropped_note: 'Some requested refs resolved to missing or Pro (paid) components and were omitted — see per-id errors via aura_bundle.' } : {}), ...(proFiltered ? { pro_filtered_out: proFiltered, pro_note: 'Pro (paid) components were refused — free-only scaffold ships free rows.' } : {}), license_note: 'Markup and any pulled assets are all-rights-reserved per Aura Terms §4 — fine to prototype, check each page_url before commercial ship.' }); },
  };
}
