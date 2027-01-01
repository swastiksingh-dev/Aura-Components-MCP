// reference-resolution.test.mjs — shared Aura/Awwwards reference resolution,
// blueprint resolution reports, cached detail reuse and never-fabricate URLs.
import test from "node:test";
import assert from "node:assert/strict";
import { createSession } from "../../src/protocol.mjs";
import { TOOL_DEFS, createHandlers } from "../../src/tools.mjs";
import { createAwardIndex, createMemoryAwardIndex } from "../../src/awards-index.mjs";
import {
  parseReference,
  resolveAuraReference,
  resolveAwwwardsReference,
  looksLikeAuraId,
} from "../../src/reference-resolve.mjs";

const tmpDir = () => {
  const fs = process.getBuiltinModule("node:fs");
  const path = process.getBuiltinModule("node:path");
  const os = process.getBuiltinModule("node:os");
  return fs.mkdtempSync(path.join(os.tmpdir(), "aura-refres-"));
};
const STATIC_HTML = "<html><head><title>X</title></head><body></body></html>";
globalThis.fetch = async () => ({ status: 200, ok: true, text: async () => STATIC_HTML });
const DETAIL = (slug, title) => `<html><head><meta property="og:title" content="${title}" /><meta property="og:description" content="desc ${title}" /></head><body><h2>Technologies &amp; Tools</h2><span class="button button--tag">GSAP</span><h2>Elements</h2><div>Hero</div><h2>Color Palette</h2><strong>HEX</strong> #FFFFFF</body></html>`;

async function callWith(handlers, name, args) {
  const out = [];
  const { dispatch } = createSession((m) => out.push(m), { tools: TOOL_DEFS, handlers });
  await dispatch({ jsonrpc: "2.0", id: 1, method: "initialize", params: {} });
  await dispatch({ jsonrpc: "2.0", id: 2, method: "tools/call", params: { name, arguments: args } });
  return out[1];
}

test("shared resolver accepts id/slug/URL forms and rejects cross-kind references", () => {
  assert.equal(looksLikeAuraId("071C579"), true);
  assert.equal(looksLikeAuraId("071c579"), true);
  assert.equal(looksLikeAuraId("12345"), true);
  assert.equal(looksLikeAuraId("aspen-search"), false);
  assert.equal(parseReference("071C579").value, "071C579");
  assert.equal(resolveAuraReference("https://www.aura.build/component/071C579", "aura_component").value, "071C579");
  assert.equal(resolveAuraReference("aura:hero-card", "aura_component").value, "hero-card");
  assert.equal(resolveAuraReference(732, "aura_component").value, "732");
  assert.equal(resolveAuraReference("https://www.aura.build/skills/skill-1", "aura_skill").value, "skill-1");
  assert.equal(resolveAuraReference("https://www.aura.build/design-systems/sys", "aura_design_system").value, "sys");
  assert.equal(parseReference("https://WWW.AURA.BUILD/component/071C579").value, "071C579");
  assert.equal(parseReference("https://www.awwwards.com/sites/aspen-search/").value, "aspen-search");
  assert.throws(() => resolveAuraReference("https://www.aura.build/skills/skill-1", "aura_component"), (e) => e.code === "BAD_ARGS" && /Aura skill/.test(e.message));
  assert.throws(() => resolveAuraReference("https://www.awwwards.com/sites/aspen-search", "aura_component"), (e) => e.code === "BAD_ARGS" && /Awwwards reference/.test(e.message));
  assert.throws(() => resolveAuraReference("https://example.com/component/x", "aura_component"), (e) => e.code === "BAD_ARGS" && /unsupported reference URL host/.test(e.message));
  assert.throws(() => resolveAuraReference("ftp://www.aura.build/component/x", "aura_component"), (e) => e.code === "BAD_ARGS" && /http or https/.test(e.message));
  assert.throws(() => parseReference("https://www.aura.build/components?q=hero"), (e) => e.code === "BAD_ARGS" && /search URL/.test(e.message));
  assert.throws(() => parseReference("https://www.awwwards.com/sites/foo/bar"), (e) => e.code === "BAD_ARGS" && /must be \/sites\/<slug>/.test(e.message));
  assert.throws(() => parseReference("https://www.aura.build/component/a%20b"), (e) => e.code === "BAD_ARGS" && /whitespace/.test(e.message));
  assert.equal(resolveAwwwardsReference("https://www.awwwards.com/sites/Aspen-Search/?x=1").slug, "aspen-search");
  assert.equal(resolveAwwwardsReference("awwwards:071C579").slug, "071c579");
  assert.throws(() => resolveAwwwardsReference("071C579"), (e) => e.code === "BAD_ARGS" && /looks like an Aura component id/.test(e.message));
  assert.throws(() => resolveAwwwardsReference("https://www.aura.build/component/x"), (e) => e.code === "BAD_ARGS" && /Aura reference/.test(e.message));
});

test("catalogue handlers use the shared resolver for URL/id forms and reject Awwwards URLs", async () => {
  const calls = [];
  const catalog = {
    getItem: async (kind, id) => {
      calls.push([kind, id]);
      return { kind, item: { id: id === "071C579" ? 732 : id, slug: String(id), title: "Item " + id, premium: false, page_url: "https://www.aura.build/component/" + id, tags: ["hero"], content: "body", preview_html: "<div>x</div>", facets: {}, code: "x" }, cached: false };
    },
    searchCatalog: async (kind) => ({ kind, items: [], total: 0 }),
    relatedItems: async () => ({ item: { id: 1, title: "A" }, related: [] }),
    bundleItems: async (kind, ids) => Promise.all(ids.map(async (id) => ({ ok: true, id, item: (await catalog.getItem(kind, id)).item }))),
  };
  const h = createHandlers(catalog, null, null, {});
  await h.aura_get_component({ id: "https://www.aura.build/component/071C579" });
  await h.aura_get_component({ slug: "aura:hero-card" });
  await h.aura_get_skill({ id: "https://www.aura.build/skills/skill-1" });
  await h.aura_get_design_system({ slug: "https://www.aura.build/design-systems/sys" });
  await h.aura_install_component({ id: "https://www.aura.build/component/install-me" });
  await h.aura_bundle({ ids: ["https://www.aura.build/component/7", "aura:8"] });
  await h.aura_related({ kind: "components", id: "https://www.aura.build/component/071C579" });
  assert.deepEqual(calls.slice(0, 4), [
    ["components", "071C579"],
    ["components", "hero-card"],
    ["skills", "skill-1"],
    ["design_systems", "sys"],
  ]);
  assert.ok(calls.some(([k, id]) => k === "components" && id === "install-me"));
  assert.ok(calls.some(([k, id]) => k === "components" && id === "7"));
  assert.ok(calls.some(([k, id]) => k === "components" && id === "8"));
  await assert.rejects(
    () => h.aura_get_component({ id: "https://www.awwwards.com/sites/aspen-search" }),
    (e) => e.code === "BAD_ARGS" && /Awwwards reference/.test(e.message),
  );
  await assert.rejects(
    () => h.aura_use_design_system({ id: "https://www.aura.build/component/x" }),
    (e) => e.code === "BAD_ARGS" && /Aura component/.test(e.message),
  );
  await assert.rejects(
    () => h.aura_scaffold_page({ goal: "x", components: ["https://www.awwwards.com/sites/aspen-search"] }),
    (e) => e.code === "BAD_ARGS" && /Awwwards reference/.test(e.message),
  );
  const mixed = JSON.parse((await h.aura_bundle({ ids: ["https://www.aura.build/component/9", "https://www.awwwards.com/sites/aspen-search"] })).content[0].text);
  assert.equal(mixed.results.length, 2);
  assert.equal(mixed.results[0].ok, true);
  assert.equal(mixed.results[1].ok, false);
  assert.match(mixed.results[1].error, /Awwwards reference/);
});

test("award handlers reject Aura references with an actionable BAD_ARGS, never a fabricated slug", async () => {
  const h = createHandlers({}, null, null, { awardClient: null, awardIndex: createMemoryAwardIndex(), browser: null });
  await assert.rejects(
    () => h.aura_award_inspect({ mode: "site_details", slug: "071C579" }),
    (e) => e.code === "BAD_ARGS" && /looks like an Aura component id/.test(e.message),
  );
  await assert.rejects(
    () => h.aura_award_inspect({ mode: "site_details", slug: "https://www.aura.build/component/071C579" }),
    (e) => e.code === "BAD_ARGS" && /Aura reference/.test(e.message),
  );
  await assert.rejects(
    () => h.aura_award_search({ mode: "sites", slug: "https://www.aura.build/component/x" }),
    (e) => e.code === "BAD_ARGS" && /Aura reference/.test(e.message),
  );
});

test("blueprint surfaces Aura catalogue upstream failures as upstream errors, not BAD_ARGS", async () => {
  const failingCatalog = {
    getItem: async () => { throw Object.assign(new Error("catalogue unreachable"), { code: "UPSTREAM_ERROR" }); },
    searchCatalog: async (kind) => ({ kind, items: [] }),
    editorialPicks: async () => [],
  };
  const h = createHandlers(failingCatalog, null, null, { awardClient: null, awardIndex: createMemoryAwardIndex(), browser: null });
  const res = await callWith(h, "aura_design_blueprint", { goal: "x", references: ["aura:hero-card"] });
  assert.equal(res.error.code, -32000);
  assert.match(res.error.message, /catalogue unreachable/);
});

test("blueprint resolves mixed Aura + Awwwards refs, reports resolution, and never fabricates URLs", async () => {
  const calls = [];
  const client = {
    getAwardHtml: async (raw) => {
      const p = String(raw).startsWith("http") ? new URL(String(raw)).pathname : String(raw);
      calls.push(p);
      if (p === "/sites/aspen-search") return { html: DETAIL("aspen-search", "Aspen Search") };
      if (p === "/sites/b37634") return { html: DETAIL("b37634", "B Site") };
      if (p === "/sites/071c579") return { html: DETAIL("071c579", "A Site") };
      throw Object.assign(new Error("unexpected fetch " + p), { code: "UPSTREAM_ERROR" });
    },
  };
  const catalogCalls = [];
  const catalog = {
    getItem: async (kind, id) => {
      catalogCalls.push([kind, String(id)]);
      if (kind === "components" && String(id) === "071C579") {
        return { kind, item: { id: 732, slug: "071C579", title: "Hero Kit", page_url: "https://www.aura.build/component/071C579", premium: false, tags: ["hero"] } };
      }
      throw Object.assign(new Error("not found"), { code: "NOT_FOUND" });
    },
    searchCatalog: async (kind) => ({ kind, items: [] }),
    editorialPicks: async () => [],
  };
  const h = createHandlers(catalog, null, null, { awardClient: client, awardIndex: createMemoryAwardIndex(), browser: null });
  const res = await callWith(h, "aura_design_blueprint", { goal: "dark landing", references: ["https://www.aura.build/component/071C579", "aspen-search"] });
  const r = JSON.parse(res.result.content[0].text);
  assert.equal(r.references_resolution.length, 2);
  assert.deepEqual(r.references_resolution[0], {
    input: "https://www.aura.build/component/071C579",
    kind: "aura_component",
    status: "resolved-catalog",
    componentId: 732,
    componentTitle: "Hero Kit",
    sourceUrl: "https://www.aura.build/component/071C579",
  });
  assert.equal(r.references_resolution[1].kind, "awwwards");
  assert.equal(r.references_resolution[1].slug, "aspen-search");
  assert.equal(r.references_resolution[1].status, "resolved-live");
  assert.equal(r.references_resolution[1].sourceUrl, "https://www.awwwards.com/sites/aspen-search");
  assert.ok(calls.includes("/sites/aspen-search"));
  assert.ok(!calls.some((p) => p.includes("071c579") || p.includes("071C579")), "Aura id must never be fetched from Awwwards");
  assert.deepEqual(catalogCalls, [["components", "071C579"]], "lowercase Awwwards slugs must not trigger a catalogue probe");
  const serialized = JSON.stringify(r);
  assert.ok(!serialized.includes("awwwards.com/sites/071c579") && !serialized.includes("awwwards.com/sites/071C579"));
  assert.equal(r.spec.refs.length, 2);
  assert.equal(r.spec.refs[0].kind, "aura_component");
  assert.equal(r.spec.refs[0].pageUrl, "https://www.aura.build/component/071C579");
  assert.equal(r.spec.refs[1].kind, "awwwards");
  assert.equal(r.spec.refs[1].sourceUrl, "https://www.awwwards.com/sites/aspen-search");
  assert.ok(r.spec.auraMatches.some((m) => m.explicitReference && m.componentId === 732 && m.why === "explicit Aura reference"));
  assert.ok(r.markdown.includes("https://www.aura.build/component/071C579"));
  assert.ok(r.markdown.includes("https://www.awwwards.com/sites/aspen-search"));
  assert.deepEqual(r.references, ["aspen-search"]);

  const single = JSON.parse((await callWith(h, "aura_design_blueprint", { goal: "x", references: ["aura:071C579"] })).result.content[0].text);
  assert.equal(single.references_resolution.length, 1);
  assert.equal(single.references_resolution[0].status, "resolved-catalog");
  assert.equal(single.spec.auraMatches.some((m) => m.explicitReference), true);

  const beforeExplicit = catalogCalls.length;
  const explicitAwwwards = JSON.parse((await callWith(h, "aura_design_blueprint", { goal: "x", references: ["awwwards:B37634", "https://www.awwwards.com/sites/071c579"] })).result.content[0].text);
  assert.equal(catalogCalls.length, beforeExplicit, "explicit Awwwards refs must not probe the Aura catalogue");
  assert.deepEqual(explicitAwwwards.references_resolution.map((r) => [r.kind, r.slug, r.status]), [["awwwards", "b37634", "resolved-live"], ["awwwards", "071c579", "resolved-live"]]);

  const missingCatalog = {
    getItem: async () => { throw Object.assign(new Error("not found"), { code: "NOT_FOUND" }); },
    searchCatalog: async (kind) => ({ kind, items: [] }),
    editorialPicks: async () => [],
  };
  const hMissing = createHandlers(missingCatalog, null, null, { awardClient: client, awardIndex: createMemoryAwardIndex(), browser: null });
  for (const raw of ["071C579", "B37634", "ABCD1234"]) {
    const unresolved = await callWith(hMissing, "aura_design_blueprint", { goal: "x", references: [raw] });
    assert.equal(unresolved.error.code, -32602, raw + " must reject unresolved Aura refs");
    assert.match(unresolved.error.message, /could not be resolved as an Aura component/);
    assert.ok(!JSON.stringify(unresolved).includes("awwwards.com/sites"), "no fabricated Awwwards URL for " + raw);
  }
});

test("award_inspect persists full detail and blueprint/inspect reuse it when live is blocked", async () => {
  const dir = tmpDir();
  const liveClient = { getAwardHtml: async (raw) => ({ html: DETAIL(String(raw).split("/")[2], "Cached Site") }) };
  const h1 = createHandlers({}, null, null, { awardClient: liveClient, awardIndex: createAwardIndex({ dir }), browser: null });
  const first = JSON.parse((await callWith(h1, "aura_award_inspect", { mode: "site_details", slug: "https://www.awwwards.com/sites/cached-site/" })).result.content[0].text);
  assert.equal(first.evidence.detail, "fetched");
  assert.equal(first.detail.title, "Cached Site");
  assert.ok(first.evidence.detailCapturedAt);
  assert.ok(first.detail_provenance && first.detail_provenance.status === "fetched");
  assert.equal(first.detail_provenance.capturedAt, first.evidence.detailCapturedAt);
  assert.equal(first.detail_provenance.sourceUrl, "https://www.awwwards.com/sites/cached-site");

  const reopened = createAwardIndex({ dir });
  assert.equal(reopened.getStatus().counts.details, 1);
  const saved = reopened.getDetail("cached-site");
  assert.equal(saved.detail.title, "Cached Site");
  assert.ok(saved.capturedAt);
  assert.equal(saved.detail.sourceUrl, "https://www.awwwards.com/sites/cached-site");

  let blockedCalls = 0;
  const blockedClient = { getAwardHtml: async () => { blockedCalls++; const e = new Error("Awwwards blocking requests (HTTP 403)"); e.code = "UPSTREAM_ERROR"; throw e; } };
  const h2 = createHandlers({}, null, null, { awardClient: blockedClient, awardIndex: reopened, browser: null });
  const second = JSON.parse((await callWith(h2, "aura_award_inspect", { mode: "site_details", slug: "cached-site" })).result.content[0].text);
  assert.equal(second.evidence.detail, "cached");
  assert.equal(second.detail.title, "Cached Site");
  assert.equal(second.detail_provenance.status, "cached");
  assert.ok(second.detail_provenance.capturedAt);
  assert.equal(second.detail_provenance.parserVersion, 1);
  assert.equal(second.motion_static.status, "skipped-cache-hit");
  assert.equal(blockedCalls, 0, "cached details skip the live fetch");

  // Empty/interstitial live HTML must not create a bogus cached snapshot.
  const emptyClient = { getAwardHtml: async () => ({ html: "<html><head></head><body></body></html>" }) };
  const hEmpty = createHandlers({}, null, null, { awardClient: emptyClient, awardIndex: reopened, browser: null });
  reopened.upsertSites([{ slug: "empty-live", title: "Empty Live", tags: ["minimal"] }]);
  const emptyResult = JSON.parse((await callWith(hEmpty, "aura_award_inspect", { mode: "site_details", slug: "empty-live" })).result.content[0].text);
  assert.equal(emptyResult.detail, null);
  assert.equal(reopened.getDetail("empty-live"), null);
  assert.equal(reopened.getDetail("cached-site").detail.title, "Cached Site");

  // Summary-only cache reports unavailable detail, not a misleading cached detail.
  reopened.upsertSites([{ slug: "summary-only", title: "Summary Only", tags: ["minimal"] }]);
  const summaryOnly = JSON.parse((await callWith(h2, "aura_award_inspect", { mode: "site_details", slug: "summary-only" })).result.content[0].text);
  assert.equal(summaryOnly.detail, null);
  assert.equal(summaryOnly.evidence.detail, "unavailable");

  const beforeBp = blockedCalls;
  const bpRes = await callWith(h2, "aura_design_blueprint", { goal: "x", references: ["cached-site", "missing-site"] });
  const bp = JSON.parse(bpRes.result.content[0].text);
  assert.equal(bp.references_resolution.length, 2);
  assert.equal(bp.references_resolution[0].status, "cached");
  assert.equal(bp.references_resolution[0].sourceUrl, "https://www.awwwards.com/sites/cached-site");
  assert.ok(bp.references_resolution[0].capturedAt);
  assert.equal(bp.references_resolution[1].slug, "missing-site");
  assert.equal(bp.references_resolution[1].status, "unavailable");
  assert.equal("sourceUrl" in bp.references_resolution[1], false, "unresolved Awwwards ref must not emit a fabricated URL");
  assert.ok(!JSON.stringify(bp).includes("awwwards.com/sites/missing-site"));
  assert.ok(bp.markdown.includes("Cached Site"));
  assert.ok(bp.spec.refs[0].sourceUrl === "https://www.awwwards.com/sites/cached-site");
  assert.ok(bp.spec.refs[1].sourceUrl === null);
  assert.ok(blockedCalls > beforeBp, "live was attempted only for the uncached reference");
});

test("detail snapshots are bounded and memory/persistent adapters share the contract", () => {
  const fixedNow = 1700000000000;
  const record = {
    slug: "Snapshot-Site",
    detail: {
      slug: "Snapshot-Site",
      title: "Snapshot",
      description: "d".repeat(5000),
      palette: ["#FFFFFF"],
      technologies: ["GSAP"],
      technologiesInferred: true,
      technologyEvidence: "inferred from listing tags",
      elements: ["Hero"],
      awards: [{ title: "Site of the Day", date: "Jan 1, 2020" }],
      score: 7.5,
      sourceUrl: "https://www.awwwards.com/sites/snapshot-site",
    },
    capturedAt: "2026-01-01T00:00:00.000Z",
    parserVersion: 1,
  };
  const mem = createMemoryAwardIndex({ now: () => fixedNow });
  const disk = createAwardIndex({ dir: tmpDir(), now: () => fixedNow });
  mem.upsertDetail(record);
  disk.upsertDetail(record);
  const memDetail = mem.getDetail("snapshot-site");
  const diskDetail = disk.getDetail("snapshot-site");
  assert.deepEqual(memDetail, diskDetail);
  assert.equal(memDetail.detail.description.length, 2000);
  assert.equal(memDetail.detail.title, "Snapshot");
  assert.equal(memDetail.detail.technologiesInferred, true);
  assert.equal(memDetail.detail.technologyEvidence, "inferred from listing tags");
  assert.equal(memDetail.parserVersion, 1);
  assert.equal(memDetail.capturedAt, "2026-01-01T00:00:00.000Z");
  mem.upsertDetail({ ...record, capturedAt: "x".repeat(100) });
  assert.equal(mem.getDetail("snapshot-site").capturedAt.length, 40);
  assert.equal(mem.getStatus().counts.details, 1);
  assert.equal(disk.getStatus().counts.details, 1);
});
