// Parity between the persistent and in-memory award index adapters, plus
// canonical caps and truncation disclosure through the tool handler seam.
import test from "node:test";
import assert from "node:assert/strict";
import { createAwardIndex, createMemoryAwardIndex, AWARD_LIST_LIMIT, AWARD_MOTION_LIMIT_MAX } from "../../src/awards-index.mjs";
import { createHandlers } from "../../src/tools.mjs";

const tmpDir = () => {
  const fs = process.getBuiltinModule("node:fs");
  const path = process.getBuiltinModule("node:path");
  const os = process.getBuiltinModule("node:os");
  return fs.mkdtempSync(path.join(os.tmpdir(), "aura-awparity-"));
};
const FIXED_NOW = 1700000000000;

function runSequence(idx) {
  const out = {};
  out.taxCounts = idx.setTaxonomy({ colors: ["#fff", "#fff", "#000"], filters: ["webgl", "WebGL", "3d"] });
  const tax = idx.getTaxonomy();
  out.taxonomy = { colors: tax.colors, filters: tax.filters, version: tax.version };
  out.sites = idx.upsertSites([
    { slug: "A", title: "A", tags: ["minimal"], studio: "Some Studio" },
    { slug: "a", title: "A2", tags: ["minimal"], studio: "Some Studio" },
    { slug: "aspen-search", title: "Aspen", tags: ["minimal", "WebGL"], studio: "Frog Design" },
  ]);
  out.siteA = idx.getSite("A");
  out.siteList = idx.listSites(1);
  out.elements = idx.upsertElements([
    { slug: "e1", title: "Hero", category: "hero" },
    { slug: "e1", title: "Hero v2", category: "hero" },
  ]);
  out.element = idx.getElement("e1");
  out.motionEmpty = idx.searchMotion({});
  idx.recordMotion({ url: "https://x.com", stack: { libs: ["gsap"], scrollModel: "native" }, easingVocab: [{ token: "power2.out" }], capturedAt: 1 });
  out.motion = idx.searchMotion({ library: "gsap", limit: 25 });
  const watchUrl = idx.watchAdd({ kind: "url", pattern: "https://www.awwwards.com/sites/Aspen-Search/" });
  const watchTag = idx.watchAdd({ kind: "tag", pattern: "WebGL" });
  const watchStudio = idx.watchAdd({ kind: "studio", pattern: "Frog" });
  out.watchInputs = [watchUrl, watchTag, watchStudio];
  out.watches = idx.watchList();
  out.seed = idx.checkWatchesDetailed();
  idx.upsertSites([{ slug: "frog-new", title: "New", tags: ["webgl"], studio: "Frog", sourceUrl: "https://www.awwwards.com/sites/frog-new" }]);
  out.delta = idx.checkWatchesDetailed();
  idx.upsertSites([{ slug: "another-webgl", title: "W2", tags: ["webgl"] }]);
  out.plainDelta = idx.checkWatches();
  out.noop = idx.checkWatchesDetailed();
  out.removed = idx.watchRemove({ kind: "url", pattern: "aspen-search" });
  out.remainingWatches = idx.watchList().length;
  const status = idx.getStatus();
  out.status = {
    version: status.version, counts: status.counts, freshness: status.freshness, stale: status.stale,
    progress: status.progress, pendingPages: status.pendingPages, completedPages: status.completedPages,
    crawl: status.crawl, lock: status.lock,
  };
  return out;
}

test("memory and persistent index adapters share one contract", () => {
  const mem = createMemoryAwardIndex({ now: () => FIXED_NOW });
  const disk = createAwardIndex({ dir: tmpDir(), now: () => FIXED_NOW });
  assert.deepEqual(runSequence(mem), runSequence(disk));
});

test("memory adapter rejects lifecycle actions with named errors", async () => {
  const mem = createMemoryAwardIndex();
  for (const action of ["rebuild", "resume", "refresh", "newWinners"]) {
    await assert.rejects(() => mem[action]({ client: {} }), (e) => e.code === "UNSUPPORTED_OPERATION", action);
  }
});

test("canonical caps clamp lists and motion search; >200 pool surfaces truncation notes", async () => {
  const mem = createMemoryAwardIndex();
  mem.upsertSites(Array.from({ length: 250 }, (_, i) => ({ slug: "site-" + String(i).padStart(3, "0"), title: "Site " + i, tags: ["minimal"] })));
  const sitesQuery = "minimal";
  mem.upsertElements(Array.from({ length: 250 }, (_, i) => ({ slug: "el-" + String(i).padStart(3, "0"), title: "Hero " + i, category: "hero", siteSlug: "site-000" })));
  assert.equal(mem.listSites(500).length, AWARD_LIST_LIMIT);
  assert.equal(mem.listElements(500).length, AWARD_LIST_LIMIT);

  for (let i = 0; i < 30; i++) mem.recordMotion({ url: "https://m" + i + ".example", stack: { libs: ["gsap"] } });
  assert.equal(mem.searchMotion({}).items.length, 5, "canonical default limit");
  assert.equal(mem.searchMotion({ limit: 999 }).items.length, AWARD_MOTION_LIMIT_MAX, "canonical max limit");

  const h = createHandlers({}, null, null, { awardIndex: mem, awardClient: null, browser: null });
  const sites = JSON.parse((await h.aura_award_search({ mode: "sites", query: sitesQuery, limit: 5 })).content[0].text);
  assert.equal(sites.total, 200);
  assert.equal(sites.pool_truncated, true);
  assert.equal(sites.pool_total, 250);
  assert.equal(sites.pool_limit, 200);
  assert.match(sites.pool_note, /capped/);

  const elements = JSON.parse((await h.aura_award_search({ mode: "elements", query: "hero", limit: 5 })).content[0].text);
  assert.equal(elements.total, 200);
  assert.equal(elements.pool_truncated, true);
  assert.equal(elements.pool_total, 250);
  assert.equal(elements.pool_limit, 200);
  assert.match(elements.pool_note, /capped/);
});
