import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import * as facade from "../../src/awards.mjs";
import * as core from "../../src/awards-core.mjs";
import * as guard from "../../src/awards-guard.mjs";
import * as parse from "../../src/awards-parse.mjs";
import * as score from "../../src/awards-score.mjs";
import * as client from "../../src/awards-client.mjs";
import * as blueprint from "../../src/awards-blueprint.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "../..");
const seams = { core, guard, parse, score, client, blueprint };
const PUBLIC = {
  "awards-core.mjs": [
    "AWARD_ALLOWED_HOSTS", "AWARD_ASSETS_URL", "AWARD_BASE_URL", "AWARD_FILTERS", "AWARD_FILTER_NAMES",
    "AWARD_MAX_BYTES", "AWARD_RATE_MS", "AWARD_SCHEMA_VERSION", "AWARD_SECTIONS", "AWARD_TIMEOUT_MS",
    "AWARD_USER_AGENT", "awardElementUrl", "awardErr", "awardNormalizeSlug", "awardSiteUrl",
    "awardThumbnailUrl", "awardWatchTargetSlug",
  ],
  "awards-guard.mjs": [
    "awardCheckHostResolution", "awardClassifyHost", "awardClassifyIpv4", "awardClassifyIpv6",
    "awardFetchGuardedHtml", "awardFilterUrl", "awardIsBlockedHost", "awardParseIpv4", "awardParseIpv6",
    "awardReadBoundedBody", "awardValidateAwardPath", "awardValidateHttpUrl",
  ],
  "awards-parse.mjs": [
    "AWARD_PARSER_VERSION", "awardDecodeEntities", "awardIsNomineePage", "awardParseCategories",
    "awardParseDetail", "awardParseElementGallery", "awardParseElementPage", "awardParseElementsSection",
    "awardParseListing", "awardParseListingEx", "awardParseScore", "awardStripTags",
  ],
  "awards-score.mjs": [
    "awardCompareSites", "awardCompactSite", "awardExpandToken", "awardFullSite", "awardScoreSites",
    "awardSiteIdeas", "awardStemLite", "awardSuggestQueries", "awardTechFamily", "awardThemeHint",
    "awardTokens",
  ],
  "awards-client.mjs": ["awardStaticMotion", "awardStaticSummary", "createAwardClient"],
  "awards-blueprint.mjs": ["AWARD_BLUEPRINT_VERSION", "awardBuildBlueprint"],
};

function importsOf(file) {
  const src = readFileSync(join(root, "src", file), "utf8");
  return src.split(/\r?\n/).filter((line) => /^import\s/.test(line)).map((line) => {
    const m = /from\s*["']([^"']+)["']/.exec(line);
    return m ? m[1] : line;
  });
}

test("awards facade re-exports the exact public surface from seam modules", () => {
  const expected = Object.values(PUBLIC).flat().sort();
  assert.equal(expected.length, 57);
  assert.deepEqual(Object.keys(facade).sort(), expected);
  for (const [mod, names] of Object.entries(PUBLIC)) {
    const seam = seams[mod.replace(/^awards-|\.mjs$/g, "")];
    for (const name of names) assert.strictEqual(facade[name], seam[name], name + " must come from " + mod);
  }
  assert.equal("awardFreq" in facade, false);
  assert.equal("awardLuminance" in facade, false);
  assert.equal("awardBad" in facade, false);
});

test("award seams keep the acyclic dependency direction", () => {
  assert.deepEqual(importsOf("awards-core.mjs"), ["./version-stamp.mjs"], "core may import only the leaf version stamp");
  assert.deepEqual(importsOf("awards-guard.mjs"), ["./awards-core.mjs"]);
  assert.deepEqual(importsOf("awards-parse.mjs"), ["./awards-core.mjs"]);
  assert.deepEqual(importsOf("awards-score.mjs"), ["./awards-core.mjs"]);
  assert.deepEqual(importsOf("awards-client.mjs"), ["./awards-core.mjs", "./awards-guard.mjs"]);
  assert.deepEqual(importsOf("awards-blueprint.mjs"), ["./awards-core.mjs"]);
  assert.deepEqual(importsOf("awards.mjs").sort(), [
    "./awards-blueprint.mjs", "./awards-client.mjs", "./awards-core.mjs",
    "./awards-guard.mjs", "./awards-parse.mjs", "./awards-score.mjs",
  ]);
});
