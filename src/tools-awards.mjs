// Module: tools-awards ? award reference, blueprint, visual audit and motion study handlers.
import { textResult } from './protocol.mjs';
import { bad, str, num, bool, awardMode, awardLimit, awardStrArr } from './tool-validation.mjs';
import { awardErr, awardNormalizeSlug, awardValidateHttpUrl, awardFilterUrl, awardSiteUrl, awardElementUrl, awardParseListing, awardParseDetail, awardParseCategories, awardParseElementsSection, awardParseElementPage, awardTokens, awardScoreSites, awardSuggestQueries, awardCompactSite, awardFullSite, awardCompareSites, awardBuildBlueprint, awardSiteIdeas, awardStaticMotion, awardStaticSummary, awardFetchGuardedHtml, AWARD_SECTIONS, AWARD_PARSER_VERSION } from './awards.mjs';
import { AWARD_LIST_LIMIT, AWARD_MOTION_LIMIT_DEFAULT, AWARD_MOTION_LIMIT_MAX, awardBoundDetail } from './awards-index.mjs';
import { resolveAwwwardsReference, classifyBlueprintReference } from './reference-resolve.mjs';
import { cdpBandsFromHtml } from './browser-cdp.mjs';
export function awardHandlers({ catalog, awardIndex, awardClient, awardBrowser }) {
  function awardPoolTruncation(surface, pool) {
    if (pool.length < AWARD_LIST_LIMIT) return {};
    let total = null;
    try { total = awardIndex.getStatus().counts[surface]; } catch { total = null; }
    if (typeof total !== 'number' || total <= pool.length) return {};
    return {
      pool_truncated: true, pool_total: total, pool_limit: pool.length,
      pool_note: 'local index holds ' + total + ' ' + surface + '; the searchable pool is capped at the first ' + pool.length + ' — narrow filters or rebuild the index',
    };
  }
  function cachedDetailFor(slug) {
    try { return typeof awardIndex.getDetail === 'function' ? awardIndex.getDetail(slug) : null; } catch { return null; }
  }
  function detailUsable(detail) {
    const technologies = (detail && detail.technologies) || [];
    return !!(detail && (detail.title || detail.description || (detail.palette || []).length || (technologies.length && !detail.technologiesInferred) || (detail.elements || []).length || (detail.awards || []).length || detail.liveUrl));
  }
  async function awardDetailFor(slug, { withStatic = false } = {}) {
    const norm = awardNormalizeSlug(slug);
    const cached = awardIndex.getSite(norm);
    const cachedDetail = cachedDetailFor(norm);
    const parserStale = !!(cachedDetail && typeof cachedDetail.parserVersion === 'number' && cachedDetail.parserVersion !== AWARD_PARSER_VERSION);
    const fallback = (liveError) => ({
      slug: norm,
      summary: cached,
      detail: cachedDetail ? cachedDetail.detail : null,
      detailStatus: cachedDetail ? 'cached' : 'unavailable',
      detailCapturedAt: cachedDetail ? cachedDetail.capturedAt : null,
      detailParserVersion: cachedDetail ? cachedDetail.parserVersion ?? null : null,
      ...(parserStale ? { detailParserStale: true } : {}),
      liveError,
    });
    // Cached full details answer immediately (fast, offline-friendly); only
    // uncached slugs pay for the polite live fetch + static scan.
    if (cachedDetail) {
      return {
        ...fallback(null),
        ...(withStatic ? { motion_static: { status: 'skipped-cache-hit', url: cachedDetail.detail?.liveUrl || null, reason: 'cached detail returned without re-running static scan' } } : {}),
      };
    }
    if (!awardClient) return fallback('award client not wired');
    try {
      const { html } = await awardClient.getAwardHtml('/sites/' + norm);
      const parsedDetail = awardParseDetail(html, norm);
      const cachedTags = cached && Array.isArray(cached.tags) ? cached.tags : [];
      // Tags vs Technologies consistency (#5): listing tags (WebGL, 3D, …)
      // exist even when the page has no Technologies section. Backfill from
      // tags and LABEL it inferred — never present it as parsed section data.
      if ((!parsedDetail.technologies || !parsedDetail.technologies.length) && cachedTags.length) {
        parsedDetail.technologies = [...new Set(cachedTags.map((t) => String(t)))].slice(0, 12);
        parsedDetail.technologiesInferred = true;
        parsedDetail.technologyEvidence = "inferred from listing tags; page has no Technologies section";
      }
      const detail = awardBoundDetail(parsedDetail);
      if (!detail) throw new Error('live detail parser returned no usable record');
      if (!detailUsable(detail)) {
        if (cached) return fallback('live detail returned no usable evidence; kept cached summary');
        return { slug: norm, summary: cached, detail: null, detailStatus: 'unavailable', detailCapturedAt: null, liveError: 'live detail returned no usable evidence' };
      }
      const summary = { slug: norm, title: detail.title || (cached && cached.title) || norm, createdAt: (cached && cached.createdAt) || 0, tags: cachedTags, thumbnailPath: (cached && cached.thumbnailPath) || "", liveUrl: detail.liveUrl || (cached && cached.liveUrl) || null, detailPath: "/sites/" + norm, awards: (detail.awards || []).map((a) => a.title), studio: (cached && cached.studio) || null, source: "awwwards", sourceUrl: detail.sourceUrl || awardSiteUrl(norm) };
      try { awardIndex.upsertSites([summary]); } catch { /* memory fallback never fails */ }
      try {
        const media = awardParseElementsSection(html);
        if (media && media.length) awardIndex.upsertElements(media.map((m) => ({ slug: 'site-' + norm + '-' + String(m.title || 'element').toLowerCase().replace(/\W+/g, '-').slice(0, 60), title: m.title || 'Element', author: summary.studio || summary.title, builtWith: [], related: [], mediaPath: m.mediaPath, mediaType: String(m.mediaPath).endsWith('.mp4') ? 'video' : 'image', mediaUrl: awardElementUrl(m.mediaPath), category: 'uncategorized', siteSlug: norm, source: 'site', sourceUrl: summary.sourceUrl })));
      } catch { /* backfill best-effort */ }
      const capturedAt = new Date().toISOString();
      try {
        awardIndex.upsertDetail({ slug: norm, detail, sourceUrl: detail.sourceUrl, capturedAt, parserVersion: AWARD_PARSER_VERSION });
      } catch { /* detail cache best-effort */ }
      // Static motion cues (opt-in per caller: one extra bounded fetch).
      // Recorded studies stay authoritative; static markup is supplementary.
      let motionStatic = null;
      if (withStatic && summary.liveUrl) {
        try { motionStatic = await awardStaticMotion(summary.liveUrl, { timeoutMs: 2500 }); } catch { motionStatic = { status: "unavailable", url: summary.liveUrl, reason: "static scan timed out or failed" }; }
      }
      return { slug: norm, summary, detail, detailStatus: 'fetched', detailCapturedAt: capturedAt, detailParserVersion: AWARD_PARSER_VERSION, liveError: null, ...(motionStatic ? { motion_static: motionStatic } : {}) };
    } catch (e) {
      if (e && e.code === 'NOT_FOUND' && !cached) throw e;
      return fallback(String((e && e.message) || e).slice(0, 220));
    }
  }
  async function blueprintCatalogueMatches({ goal, visualDirection, details, explicitAura }) {
    const auraMatches = explicitAura.map((r) => ({ section: 'reference', componentId: r.componentId, componentTitle: r.componentTitle, pageUrl: r.pageUrl, why: 'explicit Aura reference', explicitReference: true }));
    let auraUnavailable = null;
    let sysSlugForScaffold = null;
    const SECTIONS = AWARD_SECTIONS;
    try {
      if (!catalog || typeof catalog.searchCatalog !== 'function') throw new Error('catalogue not wired');
      // Theme words from the goal ride along so section matches respect dark/light.
      const themeMatch = (goal + ' ' + (visualDirection || '')).match(/\b(dark|light)\b/i);
      const themeWord = themeMatch ? themeMatch[1].toLowerCase() : undefined;
      const seen = new Set(auraMatches.map((m) => String(m.componentId)));
      const queries = [];
      for (const sec of SECTIONS) {
        const refWords = [];
        for (const d of details) {
          const toks = awardTokens(((d.detail && d.detail.title) || '') + ' ' + ((d.detail && (d.detail.elements || []).join(' ')) || '')).slice(0, 2);
          if (toks.length) refWords.push(toks[0]);
        }
        const q = [...new Set([sec, ...refWords.slice(0, 1), themeWord].filter(Boolean))].join(' ');
        queries.push({ section: sec, q });
      }
      const sectionResults = await Promise.all(queries.map(async ({ section, q }) => {
        try {
          const r = await catalog.searchCatalog('components', { query: q, freeOnly: true, limit: 2, ...(themeWord ? { theme: themeWord } : {}) });
          return { section, q, items: (r.items || []).slice(0, 1), fallback: r && r.isFallback ? (r.fallback || 'fallback') : null };
        } catch { return { section, q, items: [], fallback: null }; }
      }));
      const fbBySection = {};
      for (const { section, fallback } of sectionResults) if (fallback && !(section in fbBySection)) fbBySection[section] = fallback;
      for (const { section, q, items } of sectionResults) {
        if (auraMatches.length >= 12) break;
        for (const it of items) {
          if (!it || it.premium !== false) continue;
          const key = String(it.id || it.slug);
          if (seen.has(key)) continue;
          seen.add(key);
          auraMatches.push({ section, componentId: it.id ?? it.slug, componentTitle: it.title, pageUrl: it.page_url, why: 'catalogue match for "' + q + '"', matchEvidence: { fallback: fbBySection[section] || null } });
          break;
        }
      }
      try {
        const sys = await catalog.searchCatalog('design_systems', { query: goal, limit: 1 });
        if (sys.items && sys.items[0]) { auraMatches.unshift({ section: 'tokens', componentId: sys.items[0].slug || sys.items[0].id, componentTitle: sys.items[0].title, pageUrl: sys.items[0].page_url, why: 'design-system tokens first' }); sysSlugForScaffold = sys.items[0].slug || sys.items[0].id; }
      } catch { /* optional */ }
      const covered = new Set(auraMatches.map((m) => m.section));
      const uncovered = SECTIONS.filter((s) => !covered.has(s));
      if (uncovered.length) auraUnavailable = (auraUnavailable ? auraUnavailable + '; ' : '') + 'no free catalogue match for sections: ' + uncovered.join(', ') + ' — build these from tokens + closest matched section';
      const compCount = auraMatches.filter((m) => m.section !== 'tokens' && !m.explicitReference).length;
      if (compCount < 3 && catalog && typeof catalog.editorialPicks === 'function') {
        try {
          const picks = await catalog.editorialPicks(3);
          for (const p of (picks || [])) {
            if (auraMatches.length >= 12) break;
            if (!p || p.premium !== false) continue;
            const key = String(p.id || p.slug);
            if (seen.has(key)) continue;
            seen.add(key);
            auraMatches.push({ section: 'general', componentId: p.id ?? p.slug, componentTitle: p.title, pageUrl: p.page_url, why: 'editorial fallback: goal matched nothing directly — human-grade free pick', editorial: true });
          }
          if ((picks || []).length) auraUnavailable = (auraUnavailable ? auraUnavailable + '; ' : '') + 'section queries matched thinly — editorial free picks fill the kit (marked editorial:true)';
        } catch { /* brief stays thin but honest */ }
      }
    } catch (e) { auraUnavailable = String((e && e.message) || e).slice(0, 200); }
    return { auraMatches, auraUnavailable, sysSlugForScaffold };
  }
  return {
    aura_award_search: async (a) => { a = a || {}; const mode = awardMode(a.mode, ['sites', 'categories', 'elements', 'motion'], 'mode');
      const limit = awardLimit(a.limit, 5, 25); const offset = Math.max(0, a.offset ?? 0); const full = a.full === undefined ? false : bool(a.full, 'full');
      if (mode === 'categories') {
        let tax = awardIndex.getTaxonomy();
        let source = 'local-index';
        if ((!tax.filters.length && !tax.colors.length) && awardClient) {
          try { const { html } = await awardClient.getAwardHtml('/websites/'); const parsed = awardParseCategories(html); awardIndex.setTaxonomy(parsed); tax = awardIndex.getTaxonomy(); source = 'live'; }
          catch (e) { return textResult({ mode, colors: [], filters: [], source: 'unavailable', liveError: String((e && e.message) || e).slice(0, 220), note: 'taxonomy unavailable; rebuild the index or retry later' }); }
        }
        // Paginated: colors are few (return all); filters page with limit/offset.
        const allFilters = tax.filters || [];
        return textResult({ mode, colors: tax.colors || [], filters: allFilters.slice(offset, offset + limit), filtersTotal: allFilters.length, limit, offset, source, updatedAt: tax.updatedAt || null, note: allFilters.length > limit ? 'filters paged — raise offset for more' : undefined });
      }
      if (mode === 'motion') {
        const r = awardIndex.searchMotion({ library: str(a.library, 'library'), easing: str(a.easing, 'easing'), scrollModel: a.scrollModel === undefined ? undefined : String(a.scrollModel), limit });
        if (r.empty) return textResult({ mode, total: 0, items: [], emptyCorpus: true, note: 'no motion studies recorded yet — run aura_motion_study {mode:inspect|record} first' });
        return textResult({ mode, total: r.total, items: r.items, emptyCorpus: false });
      }
      if (mode === 'elements') {
        const q = str(a.query, 'query') || ''; const cat = str(a.category, 'category');
        let pool = awardIndex.listElements(AWARD_LIST_LIMIT);
        const poolInfo = awardPoolTruncation('elements', pool);
        if (!pool.length && awardClient && q) {
          // Honest empty: element gallery needs per-item fetches; point at winners backfill instead of scraping blindly.
          return textResult({ mode, total: 0, items: [], note: 'element corpus is empty; fetch site elements via aura_award_inspect {mode:site_elements} or record new_winners to backfill' });
        }
        let items = pool;
        if (cat) items = items.filter((e) => String(e.category || '').toLowerCase() === cat.toLowerCase() || String(e.title || '').toLowerCase().includes(cat.toLowerCase()));
        if (q) {
          const toks = awardTokens(q);
          items = items.map((e) => { const hay = (String(e.title || '') + ' ' + String(e.author || '') + ' ' + String(e.category || '')).toLowerCase(); let s = 0; for (const t of toks) if (hay.includes(t)) s++; return { e, s }; }).filter((x) => x.s > 0).sort((x, y) => y.s - x.s || String(x.e.title).localeCompare(String(y.e.title))).map((x) => x.e);
        } else items = [...items].sort((x, y) => String(x.title).localeCompare(String(y.title)));
        const page = items.slice(offset, offset + limit).map((e) => ({ slug: e.slug, title: e.title, author: e.author || null, category: e.category || null, mediaUrl: e.mediaUrl || (e.mediaPath ? awardElementUrl(e.mediaPath) : null), mediaType: e.mediaType || null, siteSlug: e.siteSlug || null, sourceUrl: e.sourceUrl || null, evidence: { source: 'awwwards' } }));
        return textResult({ mode, query: q || null, total: items.length, limit, offset, items: page, ...poolInfo, ...(page.length ? {} : { suggestions: awardSuggestQueries(q || 'hero', awardIndex.getTaxonomy()) }) });
      }
      // sites
      const query = str(a.query, 'query') || ''; const slugQ = a.slug === undefined ? undefined : resolveAwwwardsReference(a.slug, { tool: 'aura_award_search' }).slug;
      const tech = str(a.technology, 'technology'); const color = str(a.color, 'color'); const awardF = a.award; const studio = str(a.studio, 'studio');
      if (awardF !== undefined && !['sotd', 'developer', 'honorable'].includes(awardF)) bad('award must be sotd|developer|honorable');
      if (color !== undefined && !/^#?[0-9a-fA-F]{6}$/.test(color.trim())) bad('color must be a hex like #FF5733');
      let pool = awardIndex.listSites(AWARD_LIST_LIMIT);
      let liveError = null, liveRefreshed = false;
      if (!pool.length && awardClient) {
        try {
          const { html } = await awardClient.getAwardHtml(awardFilterUrl({ color: color ? '#' + String(color).replace('#', '') : undefined, tags: a.tags, technology: tech, award: awardF }));
          const parsed = awardParseListing(html);
          if (parsed.length) { awardIndex.upsertSites(parsed); pool = awardIndex.listSites(AWARD_LIST_LIMIT); liveRefreshed = true; }
        } catch (e) { liveError = String((e && e.message) || e).slice(0, 220); }
      }
      const poolInfo = awardPoolTruncation('sites', pool);
      let filtered = pool;
      if (slugQ) filtered = filtered.filter((s) => s.slug === slugQ);
      if (tech) filtered = filtered.filter((s) => (s.tags || []).map((t) => String(t).toLowerCase()).includes(tech.toLowerCase()) || JSON.stringify(s).toLowerCase().includes(tech.toLowerCase()));
      if (studio) filtered = filtered.filter((s) => String(s.studio || '').toLowerCase().includes(studio.toLowerCase()));
      if (Array.isArray(a.tags) && a.tags.length) {
        const want = a.tags.map((t) => String(t).toLowerCase());
        filtered = filtered.filter((s) => want.some((w) => (s.tags || []).map((t) => String(t).toLowerCase()).includes(w)));
      }
      const { tokens, scored } = awardScoreSites(filtered, query || slugQ || '', { technology: tech, color });
      const ranked = query ? scored.filter((x) => x.score > 0).map((x) => ({ s: x.site, score: x.score, reasons: x.reasons })) : scored.map((x) => ({ s: x.site, score: x.score, reasons: x.reasons }));
      const total = ranked.length;
      const page = ranked.slice(offset, offset + limit);
      // Full-detail enrichment runs concurrently (the award client spaces
      // requests 1/s) but is capped: enriching 25 rows would take ~25s.
      const FULL_CAP = 5;
      const enrich = full ? page.slice(0, FULL_CAP) : [];
      const enriched = await Promise.all(enrich.map(async (r) => {
        try { const d = await awardDetailFor(r.s.slug); return awardFullSite(d.summary || r.s, d.detail, { score: r.score, reasons: r.reasons }); }
        catch { return awardCompactSite(r.s, { score: r.score, reasons: r.reasons }); }
      }));
      const items = page.map((r, i) => (full && i < enriched.length ? enriched[i] : awardCompactSite(r.s, { score: r.score, reasons: r.reasons })));
      const out = { mode, query: query || null, tokens, total, limit, offset, items, source: liveRefreshed ? 'live' : 'local-index', ...(liveError ? { liveError } : {}),
        ...(full && page.length > FULL_CAP ? { full_enrichment_capped: FULL_CAP, full_note: 'only the first ' + FULL_CAP + ' hits carry full detail (polite-fetch bound); the rest are compact' } : {}),
        corpusNote: liveRefreshed ? 'local index was empty; seeded from one polite live listing fetch (rebuild the index for depth)' : 'ranked from the local index; rebuild/refresh the index when stale',
        ...poolInfo };
      if (!items.length && !liveError) { out.suggestions = awardSuggestQueries(query || 'portfolio', awardIndex.getTaxonomy()); out.note = 'zero-match (not a failure): try a suggestion'; }
      if (!items.length && liveError) out.note = 'upstream fetch failed; local index also empty — retry later, do not treat as zero-match';
      return textResult(out); },
    aura_award_inspect: async (a) => { a = a || {}; const mode = awardMode(a.mode, ['site_details', 'site_elements', 'element', 'compare_sites'], 'mode');
      if (mode === 'element') {
        const slug = awardNormalizeSlug(a.elementSlug || bad('elementSlug (string) is required'));
        let rec = awardIndex.getElement(slug);
        if (!rec && awardClient) {
          try { const { html } = await awardClient.getAwardHtml('/inspiration/' + slug); const parsed = awardParseElementPage(html); if (parsed) { awardIndex.upsertElements([{ ...parsed }]); rec = awardIndex.getElement(slug) || parsed; } } catch (e) { if (e && e.code === 'NOT_FOUND') throw e; }
        }
        if (!rec) { const e = new Error('element not found: ' + slug); e.code = 'NOT_FOUND'; throw e; }
        return textResult({ mode, element: rec });
      }
      if (mode === 'compare_sites') {
        const slugs = awardStrArr(a.slugs, 'slugs', 3) || bad('slugs (array of 2-3) is required');
        if (slugs.length < 2) bad('compare_sites needs 2-3 slugs');
        const normed = slugs.map((s) => resolveAwwwardsReference(s, { tool: 'aura_award_inspect' }).slug);
        // Concurrent detail fetch (polite 1/s via the client); NOT_FOUND on
        // any ref still throws, other failures stay per-ref unavailable.
        const settled = await Promise.all(normed.map(async (s) => {
          try { return { ok: true, d: await awardDetailFor(s) }; }
          catch (e) { return { ok: false, slug: s, err: e }; }
        }));
        for (const r of settled) if (!r.ok && r.err && r.err.code === 'NOT_FOUND') throw r.err;
        const entries = settled.map((r) => {
          const s = r.ok ? r.d.slug : r.slug;
          let motion = null;
          try { const mr = awardIndex.searchMotion({ limit: 25 }); motion = (mr.items || []).find((m) => String(m.url || '').toLowerCase().includes(s)) || null; } catch { motion = null; }
          return { slug: s, detail: r.ok ? r.d.detail : null, motion };
        });
        const cmp = awardCompareSites(entries);
        return textResult({ mode, compared: cmp.per, shared: { technology: cmp.sharedTech, technologyFamilies: cmp.sharedTechFamilies, elements: cmp.sharedElements, elementKeywords: cmp.sharedElementKeywords, palette: cmp.sharedPalette, luminanceBands: cmp.sharedBands }, directionHints: cmp.directionHints, gaps: cmp.per.flatMap((p) => p.gaps.map((g) => p.slug + ': ' + g)), note: 'missing fields are unknown evidence, not negative proof' });
      }
      const slug = resolveAwwwardsReference(a.slug || bad('slug (string) is required'), { tool: 'aura_award_inspect' }).slug;
      const d = await awardDetailFor(slug, { withStatic: true });
      if (!d.summary && !d.detail) { const e = new Error('site not found: ' + slug); e.code = 'NOT_FOUND'; throw e; }
      if (mode === 'site_details') {
        let motion = null;
        try { const mr = awardIndex.searchMotion({ limit: 25 }); motion = (mr.items || []).find((m) => String(m.url || '').toLowerCase().includes(slug)) || null; } catch { motion = null; }
        return textResult({ mode, slug, summary: d.summary ? awardCompactSite(d.summary, null) : null, detail: d.detail, ideas: awardSiteIdeas(d.detail), ideas_contract: '0-6 ideas by held evidence (1 on thin evidence is valid); every idea is status:suggested with an observed basis, never stated fact', motion: motion || null, motion_static: d.motion_static || null, evidence: { detail: d.detail ? d.detailStatus : 'unavailable', ...(d.detailCapturedAt ? { detailCapturedAt: d.detailCapturedAt } : {}), ...(d.detailParserVersion !== undefined ? { detailParserVersion: d.detailParserVersion } : {}), ...(d.detailParserStale ? { detailParserStale: true } : {}), motion: motion ? 'cached' : 'unavailable', motion_static: d.motion_static ? d.motion_static.status : 'unavailable', ...(d.liveError ? { liveError: d.liveError } : {}) }, detail_provenance: d.detail ? { status: d.detailStatus, capturedAt: d.detailCapturedAt || null, sourceUrl: d.detail.sourceUrl || null, parserVersion: d.detailParserVersion ?? null, ...(d.detailParserStale ? { detailParserStale: true } : {}), ...(d.liveError ? { liveError: d.liveError } : {}) } : null });
      }
      // site_elements
      let elements = [];
      let poolInfo = {};
      if (d.detail && d.detail.elements) {
        const media = awardParseElementsSection((await (async () => { try { const r = await awardClient.getAwardHtml('/sites/' + slug); return r.html; } catch { return ''; } })())) || [];
        elements = (media.length ? media : d.detail.elements.map((t) => ({ title: t, mediaPath: null }))).map((m) => ({ title: m.title, mediaUrl: m.mediaPath ? awardElementUrl(m.mediaPath) : null, mediaType: m.mediaPath ? (String(m.mediaPath).endsWith('.mp4') ? 'video' : 'image') : null, siteSlug: slug, sourceUrl: awardSiteUrl(slug), evidence: { source: 'awwwards' } }));
      } else {
        const allElements = awardIndex.listElements(AWARD_LIST_LIMIT);
        const pool = allElements.filter((e) => e.siteSlug === slug);
        elements = pool.map((e) => ({ title: e.title, mediaUrl: e.mediaUrl || (e.mediaPath ? awardElementUrl(e.mediaPath) : null), mediaType: e.mediaType, siteSlug: slug, sourceUrl: e.sourceUrl || awardSiteUrl(slug), evidence: { source: 'awwwards' } }));
        poolInfo = awardPoolTruncation('elements', allElements);
      }
      return textResult({ mode, slug, sourceUrl: awardSiteUrl(slug), elements, ...poolInfo, ...(elements.length ? {} : { note: 'no Elements section on this page (legitimate empty) or detail unavailable' }) }); },
    aura_design_blueprint: async (a) => { a = a || {}; const goal = typeof a.goal === 'string' ? a.goal.trim() : bad('goal (string) is required');
      if (!goal) bad('goal (string) is required');
      const refs = awardStrArr(a.references, 'references', 5) || bad('references (array of 1-5 Aura/Awwwards references) is required');
      if (refs.length < 1 || refs.length > 5) bad('references must hold 1-5 Aura/Awwwards references — got ' + refs.length);
      const technology = str(a.technology, 'technology'); const visualDirection = str(a.visualDirection, 'visualDirection'); const responsive = str(a.responsive, 'responsive');
      const constraints = Array.isArray(a.constraints) ? a.constraints.filter((c) => typeof c === 'string').map((c) => c.slice(0, 200)).slice(0, 8) : [];
      const includeStructure = a.includeStructure === undefined ? false : bool(a.includeStructure, 'includeStructure');
      const classified = await Promise.all(refs.map((raw) => classifyBlueprintReference(raw, { catalog })));
      const unresolvedAura = classified.find((c) => c.kind === 'aura_component' && c.status !== 'resolved-catalog');
      if (unresolvedAura) {
        throw bad("reference '" + unresolvedAura.input.slice(0, 120) + "' could not be resolved as an Aura component" + (unresolvedAura.note ? " (" + unresolvedAura.note + ")" : "") + "; pass a valid Aura component id/slug/URL (use an aura: prefix for lowercase Aura slugs). No Awwwards URL was created.");
      }
      const resolved = await Promise.all(classified.map(async (c) => {
        if (c.kind !== 'awwwards') return c;
        try {
          const d = await awardDetailFor(c.slug, { withStatic: true });
          const sourceUrl = (d.detail && d.detail.sourceUrl) || (d.summary && d.summary.sourceUrl) || (d.detail || d.summary ? awardSiteUrl(c.slug) : null);
          const status = d.detailStatus === 'fetched' ? 'resolved-live' : (d.detail ? 'cached' : (d.summary ? 'cached-summary' : 'unavailable'));
          return { ...c, slug: c.slug, status, sourceUrl, detailStatus: d.detailStatus, capturedAt: d.detailCapturedAt || null, parserStale: d.detailParserStale === true, liveError: d.liveError || null, detailData: d };
        } catch (e) {
          if (e && e.code === 'NOT_FOUND') throw e;
          const liveError = String((e && e.message) || e).slice(0, 160);
          return { ...c, slug: c.slug, status: 'unavailable', sourceUrl: null, detailStatus: 'unavailable', capturedAt: null, liveError, detailData: { slug: c.slug, summary: awardIndex.getSite(c.slug), detail: null, detailStatus: 'unavailable', liveError } };
        }
      }));
      const referencesResolution = resolved.map((r) => {
        if (r.kind === 'aura_component') {
          return {
            input: r.input,
            kind: r.kind,
            status: r.status,
            ...(r.componentId !== undefined ? { componentId: r.componentId } : {}),
            ...(r.componentTitle ? { componentTitle: r.componentTitle } : {}),
            ...(r.pageUrl ? { sourceUrl: r.pageUrl } : {}),
            ...(r.note ? { note: r.note } : {}),
          };
        }
        return {
          input: r.input,
          kind: 'awwwards',
          slug: r.slug,
          status: r.status,
          ...(r.sourceUrl ? { sourceUrl: r.sourceUrl } : {}),
          ...(r.detailStatus ? { detailStatus: r.detailStatus } : {}),
          ...(r.capturedAt ? { capturedAt: r.capturedAt } : {}),
          ...(r.parserStale ? { detailParserStale: true } : {}),
          ...(r.liveError ? { liveError: r.liveError } : {}),
        };
      });
      const awardSlugs = resolved.filter((r) => r.kind === 'awwwards').map((r) => r.slug);
      const details = resolved.filter((r) => r.kind === 'awwwards').map((r) => r.detailData);
      const explicitAura = resolved.filter((r) => r.kind === 'aura_component' && r.status === 'resolved-catalog');
      const { auraMatches, auraUnavailable, sysSlugForScaffold } = await blueprintCatalogueMatches({ goal, visualDirection, details, explicitAura });
      let structureNotes = null;
      if (includeStructure) {
        if (!awardBrowser) structureNotes = 'structure not captured: browser unavailable (install Chrome or set AURA_CHROME_PATH)';
        else {
          const parts = await Promise.all(awardSlugs.slice(0, 3).map(async (s) => {
            const d = details.find((x) => x.slug === s);
            const live = d && d.detail && d.detail.liveUrl;
            if (!live) return s + ': no live URL in evidence';
            try { const st = await awardBrowser.structure(live, { viewport: 'desktop' }); return s + ': ' + st.bands.length + ' bands over ' + st.totalHeight + 'px (live-dom)'; }
            catch (e) { return s + ': structure unavailable (' + String((e && e.message) || e).slice(0, 120) + ')'; }
          }));
          structureNotes = parts.join('; ');
        }
      }
      let motionNotes = null;
      const gaps = [];
      for (const d of details) {
        if (!d.detail) gaps.push(d.slug + ': reference detail unavailable' + (d.liveError ? ' (' + d.liveError + ')' : ''));
      }
      for (const r of referencesResolution) {
        if (r.kind === 'aura_component' && r.status !== 'resolved-catalog') gaps.push(r.input + ': ' + (r.note || 'Aura reference unresolved'));
      }
      const staticCues = [];
      for (const d of details) {
        const line = awardStaticSummary(d.slug, d.motion_static);
        if (line) staticCues.push(line);
      }
      let motionRecorded = false;
      try {
        const mr = awardIndex.searchMotion({ limit: 25 });
        const hits = (mr.items || []).filter((m) => awardSlugs.some((s) => String(m.url || '').toLowerCase().includes(s)));
        if (hits.length) { motionRecorded = true; motionNotes = 'Recorded motion for ' + hits.map((h) => h.url).join(', ') + ': prefer ' + hits.map((h) => (h.stack && h.stack.libs || []).join('+') || 'css').join('; '); }
        else {
          if (staticCues.length) motionNotes = 'Static markup cues (NOT runtime observation — record a study for trigger counts/easing): ' + staticCues.join(' | ');
          gaps.push('motion: no recorded studies for these refs — run aura_motion_study {mode:inspect} on their live URLs, or follow the hand-written <500ms + prefers-reduced-motion guidance');
        }
      } catch { /* ignore */ }
      if (!includeStructure) gaps.push('structure: not requested (pass includeStructure:true for measured band evidence)');
      if (auraUnavailable) gaps.push('catalogue: ' + auraUnavailable);
      // Requested palette synthesis: hexes named in the goal/direction become
      // PROPOSED tokens (never presented as observed ref evidence), mapped
      // against the refs' observed luminance bands.
      const requestedPalette = [...new Set([...String(goal + ' ' + (visualDirection || '')).matchAll(/#([0-9a-fA-F]{6}|[0-9a-fA-F]{3})\b/g)].map((m) => { const h = m[1]; return '#' + (h.length === 3 ? h.split('').map((c) => c + c).join('') : h).toUpperCase(); }))].slice(0, 6);
      const built = awardBuildBlueprint({ goal, refs: awardSlugs, details, auraMatches, referenceReport: referencesResolution, structureNotes, motionNotes, motionRecorded, constraints, technology, visualDirection, responsive, requestedPalette, gaps });
      // next_calls: immediately executable follow-ups built ONLY from real
      // ids/urls gathered above — the agent acts without another search round.
      const compMatches = auraMatches.filter((m) => m.section !== 'tokens' && !m.editorial).slice(0, 3);
      const nextCalls = compMatches.map((m) => ({ tool: 'aura_get_component', arguments: { id: m.componentId }, why: 'read full markup for the ' + m.section + ' pick before pasting' }));
      const scaffoldComps = auraMatches.filter((m) => m.section !== 'tokens').slice(0, 8).map((m) => String(m.componentId));
      if (scaffoldComps.length) nextCalls.push({ tool: 'aura_scaffold_page', arguments: { goal, ...(sysSlugForScaffold ? { system: sysSlugForScaffold } : {}), components: scaffoldComps }, why: 'one-turn page build from the matched kit (tokens first, then markup)' });
      for (const d of details) {
        if (d.detail && d.detail.liveUrl) nextCalls.push({ tool: 'aura_motion_study', arguments: { mode: 'inspect', url: d.detail.liveUrl }, why: 'record real motion evidence for ' + d.slug + ' before animating' });
        if (nextCalls.length >= 6) break;
      }
      return textResult({ goal, references: awardSlugs, references_resolution: referencesResolution, markdown: built.markdown, spec: built.spec, auraEvidence: auraMatches.length ? { matched: auraMatches.length, sectionsCovered: [...new Set(auraMatches.map((m) => m.section))], ...(auraUnavailable ? { unavailable: auraUnavailable } : {}) } : { matched: 0, unavailable: auraUnavailable || 'catalogue lookup failed or matched nothing' }, next_calls: nextCalls, license_note: 'Reference design belongs to its creators (see sourceUrl per ref); Aura matches are all-rights-reserved per Aura Terms §4 — adapt patterns, never copy source.' }); },
    aura_visual_audit: async (a) => { a = a || {}; const mode = awardMode(a.mode, ['capture', 'structure', 'responsive', 'compare'], 'mode');
      const viewport = a.viewport === undefined ? 'desktop' : awardMode(a.viewport, ['desktop', 'mobile'], 'viewport');
      const waitStrategy = a.waitStrategy === undefined ? 'load' : awardMode(a.waitStrategy, ['load', 'networkidle'], 'waitStrategy');
      const settleMs = a.settleMs === undefined ? 1500 : num(a.settleMs, 'settleMs');
      if (typeof settleMs !== 'number' || settleMs < 0 || settleMs > 8000) bad('settleMs must be 0-8000');
      const allowLocal = a.allowLocal === undefined ? false : bool(a.allowLocal, 'allowLocal');
      // Local-file audit (P0-2): a file:// build path or plain local path is
      // readable WITHOUT a browser when allowLocal:true — parsed as labeled
      // static-html estimates (source:local-file). Screenshots still need http.
      const readLocalSource = async (raw, label) => {
        if (!allowLocal) { const e = new Error(label + ' is a local path: pass allowLocal:true to audit local builds (structure mode reads the file directly; capture needs a served http URL)'); e.code = 'UNSUPPORTED_OPERATION'; throw e; }
        let fs, path;
        try {
          const g = globalThis.process && globalThis.process.getBuiltinModule ? globalThis.process.getBuiltinModule : null;
          if (typeof g !== "function") throw new Error("needs Node 22+");
          fs = g.call(globalThis.process, "node:fs"); path = g.call(globalThis.process, "node:path");
        } catch { const e = new Error('local file audit needs Node 22+'); e.code = 'UNSUPPORTED_OPERATION'; throw e; }
        let file = String(raw);
        if (/^file:\/\//i.test(file)) { try { file = new URL(file).pathname; } catch { bad(label + ' is not a readable file URL'); } if (/^\/[A-Za-z]:\//.test(file)) file = file.slice(1); }
        if (/[\0]/.test(file) || file.length > 1000) bad(label + ' is not a readable local file');
        let html;
        try { html = fs.readFileSync(file, "utf8"); }
        catch { const e = new Error(label + ' not found or unreadable: ' + String(file).slice(0, 160)); e.code = 'NOT_FOUND'; throw e; }
        if (html.length > 1500000) html = html.slice(0, 1500000);
        const bands = cdpBandsFromHtml(html, raw);
        return { ...bands, source: 'local-file', note: 'local file estimate — tags/landmarks only, no measured layout; serve over http + allowLocal:true for live-dom bands' };
      };
      const isLocalInput = (raw) => typeof raw === 'string' && (/^file:\/\//i.test(raw) || /^[A-Za-z]:[\\/]/.test(raw) || raw.startsWith('/') || /^[^/:?#]+\.html?([?#]|$)/i.test(raw));
      const fetchStatic = async (target) => {
        // Shared guarded fetch: manual redirects with per-hop URL
        // classification + DNS guard, streaming bounded read. The old
        // redirect:'follow' fetch could land on a blocked host after a
        // server-side redirect; this one re-validates every hop.
        const got = await awardFetchGuardedHtml(target, { fetchImpl: globalThis.fetch, allowLocal, label: 'audited page' });
        if (!got.ok) {
          if (got.status === 404) { const e = new Error('page not found: ' + target); e.code = 'NOT_FOUND'; throw e; }
          throw awardErr('UPSTREAM_ERROR', 'static fetch failed for ' + target + ': ' + String(got.reason).slice(0, 200));
        }
        return got.html;
      };
      const structureOf = async (rawTarget, label, requestedViewport = viewport) => {
        if (isLocalInput(rawTarget)) return readLocalSource(rawTarget, label || 'url');
        const target = rawTarget;
        if (awardBrowser) {
          try { return await awardBrowser.structure(target, { viewport: requestedViewport, allowLocal }); }
          catch (e) {
            // Any live-dom failure degrades to labeled static estimates —
            // the audit stays usable, and the downgrade is disclosed.
            if (e && (e.code === 'BROWSER_UNAVAILABLE' || e.code === 'CAPTURE_TIMEOUT' || e.code === 'UPSTREAM_ERROR')) {
              try {
                const html = await fetchStatic(target);
                return { ...cdpBandsFromHtml(html, target), fallbackFrom: 'live-dom', fallbackWhy: String((e && e.message) || e).slice(0, 200) };
              } catch (fe) {
                const both = awardErr('UPSTREAM_ERROR', 'live-dom failed (' + String((e && e.message) || e).slice(0, 160) + ') AND static fetch failed (' + String((fe && fe.message) || fe).slice(0, 160) + ') — is the dev server running? For http://127.0.0.1 targets serve the build first (e.g. npx serve) with allowLocal:true; for files pass the path directly with allowLocal:true.');
                throw both;
              }
            }
            throw e;
          }
        }
        const html = await fetchStatic(target);
        return cdpBandsFromHtml(html, target);
      };
      if (mode === 'capture') {
        if (typeof a.url === 'string' && isLocalInput(a.url) && !/^https?:\/\//i.test(a.url)) bad('capture needs an http(s) URL — screenshots require a browser navigating a served page. Serve the build (e.g. npx serve) and pass its http://127.0.0.1:PORT URL with allowLocal:true.');
        const target = awardValidateHttpUrl(a.url || bad('url (string) is required'), { allowLocal });
        if (!awardBrowser) throw awardErr('BROWSER_UNAVAILABLE', 'capture needs Chrome: install it or set AURA_CHROME_PATH. Fallback: aura_visual_audit {mode:structure} estimates sections from static HTML without a browser.');
        try { return textResult(await awardBrowser.capture(target, { viewport, waitStrategy, settleMs, allowLocal })); }
        catch (e) {
          if (e && (e.code === 'BROWSER_UNAVAILABLE' || e.code === 'UNSUPPORTED_OPERATION')) throw e;
          throw awardErr('UPSTREAM_ERROR', 'capture failed: ' + String((e && e.message) || e).slice(0, 220) + ' — retry, or use mode:structure for a static estimate');
        }
      }
      if (mode === 'structure') {
        const raw = a.url || bad('url (string) is required');
        const target = isLocalInput(raw) ? raw : awardValidateHttpUrl(raw, { allowLocal });
        return textResult({ mode, ...(await structureOf(target, 'url')) });
      }
      if (mode === 'responsive') {
        const raw = a.url || bad('url (string) is required');
        const target = isLocalInput(raw) ? raw : awardValidateHttpUrl(raw, { allowLocal });
        const requested = a.viewports === undefined ? [320, 360, 390, 768, 1024, 1280, 1440] : a.viewports;
        if (!Array.isArray(requested) || requested.length < 1 || requested.length > 7
          || requested.some((w) => !Number.isInteger(w) || w < 320 || w > 1920)) {
          bad('viewports must contain 1-7 integer widths from 320 to 1920');
        }
        const widths = [...new Set(requested)];
        const results = [];
        const findings = [];
        let pages;
        if (isLocalInput(target)) {
          const estimate = await readLocalSource(target, 'url');
          pages = widths.map((width) => ({ width, source: estimate.source, responsive: null }));
        } else if (awardBrowser && typeof awardBrowser.responsiveAudit === 'function') {
          try {
            pages = (await awardBrowser.responsiveAudit(target, { viewports: widths, allowLocal })).results;
          } catch (e) {
            if (!e || !['BROWSER_UNAVAILABLE', 'CAPTURE_TIMEOUT', 'UPSTREAM_ERROR'].includes(e.code)) throw e;
            const estimate = isLocalInput(target)
              ? await readLocalSource(target, 'url')
              : cdpBandsFromHtml(await fetchStatic(target), target);
            pages = widths.map((width) => ({ width, source: estimate.source, responsive: null }));
          }
        } else if (!awardBrowser) {
          const estimate = isLocalInput(target)
            ? await readLocalSource(target, 'url')
            : cdpBandsFromHtml(await fetchStatic(target), target);
          pages = widths.map((width) => ({ width, source: estimate.source, responsive: null }));
        } else {
          pages = [];
          for (const width of widths) pages.push(await structureOf(target, 'url', width));
        }
        let findingCount = 0;
        const truncatedViewports = [];
        for (let index = 0; index < widths.length; index++) {
          const width = widths[index];
          const page = pages[index] || { source: 'unavailable' };
          const m = page.responsive;
          const measured = page.source === 'live-dom' && m && Number.isFinite(m.viewportWidth) && Number.isFinite(m.scrollWidth);
          results.push({
            width,
            source: page.source,
            ...(measured ? {
              measurements: {
                viewportWidth: m.viewportWidth,
                scrollWidth: m.scrollWidth,
                documentHeight: m.documentHeight,
                focusableCount: m.focusableCount,
                prefersReducedMotion: m.reducedMotion,
              },
            } : { measurements: { status: 'unavailable', reason: 'Static HTML does not expose layout geometry or computed styles.' } }),
          });
          if (measured && m.horizontalOverflow) {
            findingCount += 1 + (Array.isArray(m.offenders) ? m.offenders.length : 0);
            findings.push({
              severity: 'high', kind: 'horizontal-overflow', viewport: width,
              element: 'document', evidence: 'document scroll width ' + m.scrollWidth + 'px exceeds viewport width ' + m.viewportWidth + 'px.',
              impact: 'Page content may require horizontal scrolling or be clipped.',
              suggestedCorrection: 'Find the wide child and constrain its intrinsic/minimum width or allow intentional local scrolling.',
              confidence: 'measured',
            });
            for (const item of (Array.isArray(m.offenders) ? m.offenders : []).slice(0, 2)) {
              findings.push({
                severity: 'info', kind: 'offscreen-element-candidate', viewport: width, element: item.selector,
                evidence: 'bounding box spans ' + item.left + 'px to ' + item.right + 'px at ' + m.viewportWidth + 'px viewport width.',
                impact: 'This element extends outside the viewport bounds; it may be intentional or inside a local scroller and is not asserted as the document-overflow cause.',
                suggestedCorrection: 'Inspect its overflow/scrolling ancestors and confirm whether the offscreen position is intentional.',
                confidence: 'measured-bounds-not-causality',
              });
            }
            if ((m.offenders || []).length > 2) truncatedViewports.push(width);
          }
        }
        return textResult({
          mode, url: target, widths, results, findings, findingCount,
          findingsTruncated: findingCount > findings.length,
          omittedFindingCount: Math.max(0, findingCount - findings.length),
          truncatedViewports,
          limitations: [
            'DOM geometry detects horizontal overflow and off-screen bounds only; it does not judge visual hierarchy or screenshot similarity.',
            'Off-screen elements are candidates, not proven causes; some may be deliberate or inside local scrollers.',
            'Focusability count is a structural proxy, not keyboard-order or focus-visibility verification.',
            'Reduced-motion preference is reported, but this audit does not prove every animation responds to it.',
            'Static HTML fallback cannot measure layout; no defects are inferred from markup alone.',
            'Screenshots are not captured by default; use mode:capture at a selected viewport for a saved artifact.',
          ],
        });
      }
      const rawRef = a.referenceUrl || bad('referenceUrl (string) is required');
      const rawBuild = a.buildUrl || bad('buildUrl (string) is required');
      const normRef = isLocalInput(rawRef) ? rawRef : awardValidateHttpUrl(rawRef, { allowLocal });
      const normBuild = isLocalInput(rawBuild) ? rawBuild : awardValidateHttpUrl(rawBuild, { allowLocal });
      const [rs, bs] = await Promise.all([structureOf(normRef, 'referenceUrl'), structureOf(normBuild, 'buildUrl')]);
      const mismatches = [];
      if (rs.bands.length !== bs.bands.length) mismatches.push({ kind: 'section-count', detail: 'reference has ' + rs.bands.length + ' bands, build has ' + bs.bands.length });
      const seq = (x) => x.bands.map((b) => b.tag + ':' + (b.label || '')).join(' > ');
      if (seq(rs) !== seq(bs)) mismatches.push({ kind: 'section-order', detail: 'band tag sequence differs', reference: seq(rs).slice(0, 300), build: seq(bs).slice(0, 300) });
      if (rs.totalHeight && bs.totalHeight) {
        const ratio = bs.totalHeight / Math.max(1, rs.totalHeight);
        if (ratio < 0.7 || ratio > 1.4) mismatches.push({ kind: 'page-height', detail: 'build height ' + bs.totalHeight + 'px vs reference ' + rs.totalHeight + 'px (ratio ' + ratio.toFixed(2) + ')' });
      }
      const pal = (x) => new Set(x.bands.map((b) => String(b.background || '').toLowerCase()).filter(Boolean));
      const rp = pal(rs), bp = pal(bs);
      const onlyRef = [...rp].filter((c) => ![...bp].some((d) => d === c));
      if (onlyRef.length >= 2) mismatches.push({ kind: 'palette', detail: onlyRef.length + ' reference backgrounds absent in build: ' + onlyRef.slice(0, 4).join(', ') });
      return textResult({ mode, reference: rs, build: bs, mismatches, manualJudgment: ['imagery tone and spacing rhythm need human eyes', 'motion/interaction parity is not covered here — see aura_motion_study'], metrics: { refBands: rs.bands.length, buildBands: bs.bands.length }, sources: [rs.source, bs.source], ...((rs.source !== 'live-dom' || bs.source !== 'live-dom') ? { estimateNote: 'one or both sides are layout estimates (no measured offsets) — counts/order still comparable, heights are not' } : {}) }); },
    aura_motion_study: async (a) => { a = a || {}; const mode = awardMode(a.mode, ['inspect', 'record', 'search'], 'mode');
      if (mode === 'search') {
        const r = awardIndex.searchMotion({ library: str(a.library, 'library'), easing: str(a.easing, 'easing'), scrollModel: a.scrollModel === undefined ? undefined : String(a.scrollModel), limit: awardLimit(a.frames, AWARD_MOTION_LIMIT_DEFAULT, AWARD_MOTION_LIMIT_MAX) });
        if (r.empty) return textResult({ mode, total: 0, items: [], emptyCorpus: true, note: 'no motion studies stored yet' });
        return textResult({ mode, total: r.total, items: r.items, emptyCorpus: false });
      }
      const allowLocal = a.allowLocal === undefined ? false : bool(a.allowLocal, 'allowLocal');
      const viewport = a.viewport === undefined ? 'desktop' : awardMode(a.viewport, ['desktop', 'mobile'], 'viewport');
      const target = awardValidateHttpUrl(a.url || bad('url (string) is required'), { allowLocal });
      if (!awardBrowser) throw awardErr('BROWSER_UNAVAILABLE', 'motion ' + mode + ' needs Chrome: install it or set AURA_CHROME_PATH. Fallback motion plan (generic, NOT observed): entrances <500ms ease-out; scroll reveals via IntersectionObserver; hover 1.03 + shadow; easing ease-out/cubic-bezier(.22,1,.36,1); prefers-reduced-motion disables parallax/scrub. aura_motion_study {mode:search} still queries stored studies.');
      if (mode === 'inspect') {
        const study = await awardBrowser.motionInspect(target, { viewport, allowLocal });
        try { awardIndex.recordMotion(study); } catch { /* memory fallback never fails */ }
        return textResult({ mode, study });
      }
      const frames = a.frames === undefined ? 8 : num(a.frames, 'frames');
      if (typeof frames !== 'number' || frames < 2 || frames > 16) bad('frames must be 2-16');
      const durationMs = a.durationMs === undefined ? 12000 : num(a.durationMs, 'durationMs');
      if (typeof durationMs !== 'number' || durationMs < 4000 || durationMs > 30000) bad('durationMs must be 4000-30000');
      const rec = await awardBrowser.recordFrames(target, { frames: Math.floor(frames), viewport, allowLocal, durationMs: Math.floor(durationMs) });
      if (rec.study) { try { awardIndex.recordMotion(rec.study); } catch { /* ignore */ } }
      let video = null, videoAvailable = false, videoHint = null;
      try {
        const enc = await awardBrowser.encodeWebm(rec.frames, {});
        video = enc.video; videoAvailable = !!enc.available; videoHint = enc.hint || null;
      } catch (e) { videoHint = String((e && e.message) || e).slice(0, 160); }
      if (!videoAvailable && !videoHint) videoHint = 'ffmpeg not found; install ffmpeg or set AURA_FFMPEG_PATH for .webm output — frame JPEGs retained';
      return textResult({ mode, url: target, study: rec.study, frames: rec.frames, frameCount: rec.frameCount, video, video_available: videoAvailable, ...(videoHint ? { videoHint } : {}), ...(rec.retentionNote ? { retentionNote: rec.retentionNote } : {}) }); },
    aura_award_index: async (a) => { a = a || {}; const action = awardMode(a.action, ['status', 'rebuild', 'resume', 'refresh', 'new_winners', 'watch_add', 'watch_list', 'watch_remove'], 'action');
      if (action === 'status') return textResult({ action, ...awardIndex.getStatus() });
      if (action === 'watch_list') return textResult({ action, watches: awardIndex.watchList() });
      if (action === 'watch_add') {
        const kind = awardMode(a.kind, ['studio', 'tag', 'url'], 'kind');
        if (typeof a.pattern !== 'string' || !a.pattern.trim()) bad('pattern (string) is required');
        const pattern = kind === 'url' ? resolveAwwwardsReference(a.pattern, { tool: 'aura_award_index' }).slug : a.pattern;
        return textResult({ action, watch: awardIndex.watchAdd({ kind, pattern, award: a.award }) });
      }
      if (action === 'watch_remove') {
        const kind = awardMode(a.kind, ['studio', 'tag', 'url'], 'kind');
        if (typeof a.pattern !== 'string' || !a.pattern.trim()) bad('pattern (string) is required');
        const pattern = kind === 'url' ? resolveAwwwardsReference(a.pattern, { tool: 'aura_award_index' }).slug : a.pattern;
        return textResult({ action, ...awardIndex.watchRemove({ kind, pattern }) });
      }
      if (action === 'new_winners') {
        if (!awardClient) throw awardErr('UNSUPPORTED_OPERATION', 'new_winners needs an award client (server wiring)');
        const r = await awardIndex.newWinners({ client: awardClient, award: a.award || 'sotd' });
        let deltas = []; let seeded = [];
        try {
          if (awardIndex.checkWatchesDetailed) { const w = awardIndex.checkWatchesDetailed(); deltas = w.deltas || []; seeded = w.seeded || []; }
          else deltas = awardIndex.checkWatches ? awardIndex.checkWatches() : [];
        } catch { deltas = []; seeded = []; }
        return textResult({ action, ...r, watchDeltas: deltas, ...(seeded.length ? { watchBaselineSeeded: seeded, watchBaselineNote: 'first check for these watches seeded their baseline silently — future deltas report newly indexed matches only' } : {}) });
      }
      if (!awardClient) throw awardErr('UNSUPPORTED_OPERATION', action + ' needs an award client (server wiring)');
      const maxPages = a.maxPages === undefined ? 5 : num(a.maxPages, 'maxPages');
      if (typeof maxPages !== 'number' || maxPages < 1 || maxPages > 20) bad('maxPages must be 1-20 (bounded crawl per call; resume for more)');
      // Bounded crawl: the index layer owns the plan; maxPages caps fetches
      // THIS call so a plan advances across calls instead of re-crawling the
      // same prefix. No tag slicing here — the stored plan defines the pages.
      const args = { client: awardClient, maxPages: Math.floor(maxPages) };
      const r = action === 'refresh' ? await awardIndex.refresh(args) : action === 'resume' ? await awardIndex.resume(args) : await awardIndex.rebuild(args);
      return textResult({ action, ...r, note: r.note || 'page budget reached; call resume to continue the same plan' }); },
  };
}
