import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { TOOL_DEFS } from "../../src/tools.mjs";
import { PKG_VERSION } from "../../src/version-stamp.mjs";
import { AWARD_USER_AGENT } from "../../src/awards.mjs";
import { loadConfig } from "../../src/config.mjs";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const escapeRegExp = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

test("README publishes the current unique tool names and no moving catalogue totals", () => {
  const readme = read("../../README.md");
  const index = readme.slice(readme.indexOf("## Tools"), readme.indexOf("## Limits"));
  const published = [...new Set(index.match(/`aura_[a-z_]+`/g) || [])].map((x) => x.slice(1, -1)).sort();
  const actual = TOOL_DEFS.map((tool) => tool.name).sort();
  const snapshot = JSON.parse(read("tool-definitions.json"));
  assert.deepEqual(published, actual);
  assert.deepEqual(snapshot.map((tool) => tool.name).sort(), actual);
  assert.match(readme, new RegExp(`exposes \\*\\*${actual.length} tools\\*\\*`, "i"));
  assert.doesNotMatch(readme, /\b(?:2,495|30,688|725|192) (?:free )?(?:components|assets|design systems|skills)\b/i);
});

test("tool-definitions snapshot deep-equals the live 35-tool contract", () => {
  const snapshot = JSON.parse(read("tool-definitions.json"));
  assert.equal(TOOL_DEFS.length, 35);
  assert.deepEqual(snapshot, TOOL_DEFS);
});

test("runtime version identifiers follow package.json", () => {
  const pkg = JSON.parse(read("../../package.json"));
  assert.equal(PKG_VERSION, pkg.version);
  assert.ok(AWARD_USER_AGENT.endsWith("aura-components-mcp/" + pkg.version));
  assert.equal(loadConfig({}).userAgent, "aura-components-mcp/" + pkg.version);
});

test("release-facing docs match package metadata and the 2.5 source version", () => {
  const pkg = JSON.parse(read("../../package.json"));
  const docs = {
    README: read("../../README.md"),
    SETUP: read("../../SETUP.md"),
    CHANGELOG: read("../../CHANGELOG.md"),
  };
  assert.equal(pkg.version, "2.5.0");
  assert.equal(pkg.engines.node, ">=22");
  assert.deepEqual(pkg.dependencies || {}, {});
  assert.ok(!pkg.files.some((entry) => /^docs(\/|$)/.test(entry)), "package must not ship docs/");

  for (const [name, text] of Object.entries(docs)) {
    assert.match(text, /\b2\.5\.0\b/, `${name} must name package version 2.5.0`);
  }
  assert.match(docs.README, /aura-components-mcp@2\.5\.0/);
  assert.match(docs.SETUP, /aura-components-mcp@2\.5\.0/);
  assert.match(docs.README, /published on npm/i);
  assert.match(docs.README, /npm and GitHub releases ship together/i);
  assert.match(docs.SETUP, /published on npm/i);
  assert.match(docs.CHANGELOG, /published on npm/i);
  for (const [name, text] of Object.entries(docs)) {
    assert.doesNotMatch(text, /still serves \*\*2\.0\.1\*\*|until 2\.5\.0 is published|after 2\.5\.0 is published|until release approval/i, `${name} still carries stale publishing copy`);
  }
  assert.match(docs.CHANGELOG, /## \[2\.5\.0\]/);
  assert.match(docs.CHANGELOG, /## \[2\.0\.1\]/);
  assert.match(docs.SETUP, /does not require Chrome, ffmpeg, or REA/);
  assert.match(docs.README, /## Ethics, disclaimer & before use/);
  assert.match(docs.README, /provided \*\*“as is”\*\*/);
  assert.doesNotMatch(docs.SETUP, /35 `aura_\*` tools|31 `aura_\*` tools/);

  const currentDocs = {
    README: docs.README,
    SETUP: docs.SETUP,
    CHANGELOG: docs.CHANGELOG.split(/^## \[2\.0\.1\]/m)[0],
  };
  const staleClaims = [
    /not a published v2 release/i,
    /not yet published/i,
    /not published yet/i,
    /latest[^.\n]{0,40}1\.7\.3/i,
    /1\.7\.3[^.\n]{0,40}latest/i,
  ];
  for (const [name, text] of Object.entries(currentDocs)) {
    for (const pattern of staleClaims) {
      assert.doesNotMatch(text, pattern, `${name} contains a stale release claim: ${pattern}`);
    }
    assert.doesNotMatch(text, /aura-components-mcp@2\.0\.0/, `${name} still pins 2.0.0`);
  }
});

test("README local links/assets resolve and development checks are described honestly", () => {
  const readme = read("../../README.md");
  const pkg = JSON.parse(read("../../package.json"));
  const links = [...readme.matchAll(/\]\(([^)]+)\)/g)].map((m) => m[1].split("#")[0]);
  const htmlRefs = [...readme.matchAll(/<(?:img|source|a)\b[^>]*\b(?:src|href)="([^"]+)"/g)].map((m) => m[1].split("#")[0]);
  for (const link of [...links, ...htmlRefs]) {
    if (!link || /^(?:https?:|mailto:|data:)/i.test(link)) continue;
    assert.ok(existsSync(new URL(`../../${link}`, import.meta.url)), `missing README target: ${link}`);
  }
  for (const entry of pkg.files) {
    assert.ok(existsSync(new URL(`../../${entry}`, import.meta.url)), `missing package files entry: ${entry}`);
  }
  assert.match(readme, /\*\*Version 2\.5\.0\*\* is published on npm/, "README must state that 2.5.0 is published on npm");
  assert.doesNotMatch(readme, /docs\/v2|docs\/architecture/, "README should not reference the removed docs folder");
  assert.ok(existsSync(new URL("../../assets/aura-mcp-demo.gif", import.meta.url)), "README demo GIF must exist");
  assert.ok(existsSync(new URL("../../assets/banner-rounded.png", import.meta.url)), "README rounded banner must exist");
  assert.ok(existsSync(new URL("../../assets/readme-workflow.png", import.meta.url)), "README workflow image must exist");
  assert.ok(existsSync(new URL("../../assets/readme-highlights.png", import.meta.url)), "README highlights image must exist");
  assert.match(readme, /https:\/\/aura-mcp-web\.vercel\.app\//, "README must link the official website");
  assert.match(readme, /## Changelog[\s\S]*<details>[\s\S]*v1\.2\.0[\s\S]*v2\.5\.0/, "README must include a collapsible full changelog");
  assert.match(readme, /\| `v1\.2\.0` \|[\s\S]*\| `v2\.5\.0` \|/, "README changelog must list original through current versions");
  assert.match(readme, /npm run verify.*live network/is);
  assert.match(readme, /## Update reminder & privacy/);
  assert.match(readme, /no usage data, prompts, files, or personal data are transferred/i);
  assert.match(readme, /published \*\*main release\*\*.*not sub-branches, forks/i);
});

test("agent instructions point to the compact docs and avoid removed paths", () => {
  const agents = read("../../AGENTS.md");
  assert.match(agents, /README\.md/);
  assert.match(agents, /SETUP\.md/);
  assert.doesNotMatch(agents, /docs\/v2\/PROGRESS\.md/);
  assert.doesNotMatch(agents, /\.aura-components version 2\.0\//);
  assert.doesNotMatch(agents, /\.aura-componentsversion2\.0/);
});
