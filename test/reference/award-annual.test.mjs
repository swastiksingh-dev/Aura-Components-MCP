// award-annual.test.mjs — official Awwwards annual API parsing and
// blocked-HTML fallback for index refresh/new_winners.
import test from "node:test";
import assert from "node:assert/strict";
import { createAwardIndex } from "../../src/awards-index.mjs";
import { createAwardClient } from "../../src/awards.mjs";
import { awardParseAnnualCategories, awardParseAnnualSite, awardAnnualNomineePath } from "../../src/awards-annual.mjs";

const tmpDir = () => {
  const fs = process.getBuiltinModule("node:fs");
  const path = process.getBuiltinModule("node:path");
  const os = process.getBuiltinModule("node:os");
  return fs.mkdtempSync(path.join(os.tmpdir(), "aura-annual-"));
};

const CATEGORIES = {
  data: [
    { id: "/api/annual/categories/1", attributes: { _id: "c1", name: "Site of the Year", slug: "site-of-the-year", _type: "site", nominees: ["n1", "n2", "n1"] } },
    { id: "/api/annual/categories/2", attributes: { _id: "c2", name: "Agency of the Year", slug: "agency-of-the-year", _type: "user", nominees: ["u1"] } },
  ],
};
const nominee = (slug, name, extra = {}) => ({
  data: {
    id: "/api/annual/nominees/sites/" + slug,
    type: "Site Nominee",
    attributes: {
      slug, name,
      date: "2025-04-10T00:00:00+00:00",
      description: "A described site",
      designBy: "Some Studio",
      url: "https://example.com/" + slug,
      awwwardsUrl: "https://www.awwwards.com/sites/" + slug,
      images: ["https://assets.awwwards.com/awards/" + slug + ".jpg"],
      videos: [],
      thumbnail: "https://assets.awwwards.com/awards/" + slug + ".jpg",
      score: 7.71,
      ...extra,
    },
  },
});
const blockedError = () => Object.assign(new Error("awwwards is blocking requests (HTTP 403). Try again later; blocks are never retried."), { code: "UPSTREAM_ERROR", blocked: true, status: 403 });

test("annual parsers filter site categories and map bounded site/detail records", () => {
  const parsed = awardParseAnnualCategories(CATEGORIES);
  assert.equal(parsed.diagnostics.total, 2);
  assert.equal(parsed.diagnostics.siteCategories, 1);
  assert.equal(parsed.categories[0].slug, "site-of-the-year");
  assert.deepEqual(parsed.categories[0].nominees, ["n1", "n2", "n1"]);
  assert.equal(awardParseAnnualCategories({}).categories.length, 0);
  assert.equal(awardAnnualNomineePath("a b"), "/api/annual/nominees/sites/a%20b");

  const mapped = awardParseAnnualSite(nominee("Mario-Roudil", "Mario Roudil"), { categoryName: "Site of the Year", categorySlug: "site-of-the-year", retrievedAt: "2026-01-01T00:00:00.000Z" });
  assert.equal(mapped.site.slug, "mario-roudil");
  assert.equal(mapped.site.title, "Mario Roudil");
  assert.equal(mapped.site.studio, "Some Studio");
  assert.equal(mapped.site.liveUrl, "https://example.com/Mario-Roudil");
  assert.equal(mapped.site.sourceUrl, "https://www.awwwards.com/sites/mario-roudil");
  assert.deepEqual(mapped.site.tags, ["site-of-the-year"]);
  assert.ok(mapped.site.thumbnailUrl.endsWith(".jpg"));
  assert.equal(mapped.detail.nominee, true);
  assert.equal(mapped.detail.score, 7.71);
  assert.equal(mapped.detail.retrievedAt, "2026-01-01T00:00:00.000Z");
  assert.equal(awardParseAnnualSite({ data: { attributes: {} } }), null);
  const unsafe = awardParseAnnualSite(nominee("x", "X", { url: "javascript:alert(1)", thumbnail: "file:///x.jpg", images: [], designBy: "d".repeat(500) }));
  assert.equal(unsafe.site.liveUrl, null);
  assert.equal(unsafe.site.thumbnailUrl, undefined);
  assert.equal(unsafe.site.studio.length, 120);
});

test("refresh falls back to the official annual API when the HTML listing is blocked", async () => {
  const idx = createAwardIndex({ dir: tmpDir(), now: () => 1767225600000 });
  const calls = [];
  const client = {
    getAwardHtml: async () => { throw blockedError(); },
    getAwardJson: async (path) => {
      calls.push(path);
      if (path === "/api/annual/categories") return { json: CATEGORIES };
      const m = /^\/api\/annual\/nominees\/sites\/(.+)$/.exec(path);
      if (m) return { json: nominee("site-" + m[1], "Site " + m[1]) };
      throw new Error("unexpected " + path);
    },
  };
  const report = await idx.refresh({ client, maxPages: 5 });
  assert.equal(report.source, "official-annual-api");
  assert.equal(report.fallbackFrom, "blocked-403");
  assert.equal(report.sitesIndexed, 2);
  assert.equal(report.complete, true);
  assert.ok(calls.includes("/api/annual/categories"));
  assert.deepEqual(calls.slice(1).sort(), ["/api/annual/nominees/sites/n1", "/api/annual/nominees/sites/n2"]);
  const status = idx.getStatus();
  assert.equal(status.counts.sites, 2);
  assert.equal(status.counts.details, 2);
  assert.equal(status.stale, false);
  assert.equal(status.provenance.source, "official-annual-api");
  assert.equal(status.progress.source, "official-annual-api");
  assert.equal(idx.getSite("site-n1").title, "Site n1");
  assert.equal(idx.getDetail("site-n1").detail.title, "Site n1");
  assert.equal(idx.getDetail("site-n1").detail.nominee, true);
  assert.match(report.note, /official public annual API/);
});

test("annual fallback is bounded by maxPages and resumable without losing progress", async () => {
  const idx = createAwardIndex({ dir: tmpDir() });
  const many = { data: [{ attributes: { _id: "c1", name: "Site of the Year", slug: "site-of-the-year", _type: "site", nominees: ["n1", "n2", "n3", "n4", "n5"] } }] };
  const calls = [];
  const client = {
    getAwardHtml: async () => { throw blockedError(); },
    getAwardJson: async (path) => {
      calls.push(path);
      if (path === "/api/annual/categories") return { json: many };
      const id = path.split("/").pop();
      return { json: nominee("site-" + id, "Site " + id) };
    },
  };
  const r1 = await idx.refresh({ client, maxPages: 2 });
  assert.equal(r1.source, "official-annual-api");
  assert.equal(r1.complete, false);
  assert.equal(r1.sitesIndexed, 2);
  assert.equal(r1.pending, 3);
  assert.equal(r1.skipped, 0);
  assert.equal(calls.filter((p) => p.includes("/nominees/")).length, 2, "request budget respected");
  const r2 = await idx.resume({ client, maxPages: 2 });
  assert.equal(r2.complete, false);
  assert.equal(r2.sitesIndexed, 2);
  assert.equal(r2.pending, 1);
  assert.equal(calls.filter((p) => p.includes("/nominees/")).length, 4);
  const r3 = await idx.resume({ client, maxPages: 2 });
  assert.equal(r3.complete, true);
  assert.equal(r3.sitesIndexed, 1);
  assert.equal(idx.getStatus().counts.sites, 5);
  assert.equal(calls.filter((p) => p.includes("/nominees/")).length, 5);
});

test("new_winners annual fallback is scoped, bounded and preserves HTML baselines across recovery", async () => {
  const idx = createAwardIndex({ dir: tmpDir() });
  let mode = "html";
  const htmlListing = '<div data-collectable-model-value="{&quot;slug&quot;:&quot;html-1&quot;,&quot;title&quot;:&quot;HTML 1&quot;,&quot;createdAt&quot;:1,&quot;tags&quot;:[],&quot;images&quot;:{},&quot;type&quot;:&quot;submission&quot;}"><a href="/sites/html-1">x</a></div>';
  const client = {
    getAwardHtml: async () => {
      if (mode === "blocked") throw blockedError();
      return { html: htmlListing };
    },
    getAwardJson: async (path) => {
      if (path === "/api/annual/categories") return { json: CATEGORIES };
      if (path === "/api/annual/nominees/sites/n1") return { json: nominee("w1", "W1") };
      return { json: nominee("w2", "W2") };
    },
  };
  const seeded = await idx.newWinners({ client, award: "sotd" });
  assert.equal(seeded.seeded, true);
  mode = "blocked";
  const fallback = await idx.newWinners({ client, award: "sotd" });
  assert.equal(fallback.source, "official-annual-api");
  assert.equal(fallback.degraded, true);
  assert.equal(fallback.baselinePreserved, true);
  assert.deepEqual(fallback.newWinners, [], "annual nominees are not reported as SOTD winners");
  assert.equal(fallback.scope, "annual-site-of-the-year");
  assert.equal(fallback.parser.category, "site-of-the-year");
  assert.equal(idx.getSite("w1").title, "W1");
  assert.equal(idx.getStatus().counts.sites, 3);
  mode = "html";
  const recovered = await idx.newWinners({ client, award: "sotd" });
  assert.equal(recovered.seeded, false);
  assert.deepEqual(recovered.newWinners, [], "HTML recovery must not diff against annual nominees");
});

test("official API blocks are not retried or hidden when the fallback also fails", async () => {
  const idx = createAwardIndex({ dir: tmpDir() });
  const client = {
    getAwardHtml: async () => { throw blockedError(); },
    getAwardJson: async () => { throw blockedError(); },
  };
  await assert.rejects(() => idx.refresh({ client, maxPages: 5 }), (e) => e.code === "UPSTREAM_ERROR" && e.blocked === true && e.status === 403);
  await assert.rejects(() => idx.newWinners({ client, award: "sotd" }), (e) => e.blocked === true);
});

test("index stale flag compares parsed timestamps and ages an old refresh", () => {
  const fs = process.getBuiltinModule("node:fs");
  const path = process.getBuiltinModule("node:path");
  const dir = tmpDir();
  fs.writeFileSync(path.join(dir, "meta.json"), JSON.stringify({
    version: 1,
    updatedAt: "2020-01-01T00:00:00.000Z",
    indexStatus: { startedAt: "2020-01-01T00:00:00.000Z", finishedAt: "2020-01-01T00:00:05.000Z", pagesDone: 1, pagesTotal: 1, sitesIndexed: 1 },
    progress: [], baselines: {}, watches: [], crawl: null,
  }));
  const idx = createAwardIndex({ dir });
  assert.equal(idx.getStatus().freshness, "2020-01-01T00:00:05.000Z");
  assert.equal(idx.getStatus().stale, true);
});

test("client.getAwardJson parses JSON through the same guarded polite fetch path", async () => {
  const reply = (status, text) => ({ status, ok: status >= 200 && status < 300, headers: { get: () => null }, text: async () => text });
  const client = createAwardClient({ rateMs: 0, fetchImpl: async () => reply(200, '{"ok":true}') });
  const got = await client.getAwardJson("/api/annual/categories");
  assert.deepEqual(got.json, { ok: true });
  assert.equal(got.finalUrl, "https://www.awwwards.com/api/annual/categories");
  const bad = createAwardClient({ rateMs: 0, fetchImpl: async () => reply(200, "<html>not json</html>") });
  await assert.rejects(() => bad.getAwardJson("/api/annual/categories"), /invalid JSON/);
});
