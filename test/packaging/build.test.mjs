// build.test.mjs — the source-to-dist bundle is deterministic and current.
import test from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { Script } from "node:vm";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { BUILD_ORDER, SERVER_MODULE, assertBundle, assertManifestComplete, bundleFrom, bundleSource, normalizeNewlines, prep } from "../../scripts/bundle.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "../..");
const pkg = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));

function readSources() {
  const sources = {};
  for (const f of [SERVER_MODULE, ...BUILD_ORDER]) sources[f] = readFileSync(join(root, "src", f), "utf8");
  return sources;
}

test("bundle is byte-identical from LF and CRLF checkouts", () => {
  const sources = readSources();
  const lf = {};
  const crlf = {};
  for (const [name, text] of Object.entries(sources)) {
    lf[name] = normalizeNewlines(text);
    crlf[name] = lf[name].replace(/\n/g, "\r\n");
  }
  assert.equal(bundleFrom(crlf, pkg.version), bundleFrom(lf, pkg.version));
});

test("committed dist matches a fresh bundle from source", () => {
  const fresh = bundleSource({ root, version: pkg.version });
  const committed = readFileSync(join(root, "dist", "server.js"), "utf8");
  assert.equal(committed, fresh, "dist/server.js is stale — run npm run build");
  assert.doesNotThrow(() => new Script(committed.replace(/^#![^\n]*\n/, "")), "bundled dist must parse as a plain script");
});

test("bundle guard rejects leaked ESM and unresolved version stamps", () => {
  for (const leaked of [
    "import x from 'y';\n",
    "import{x}from'./y.mjs';\n",
    "export function x() {}\n",
    "export*from'./y.mjs';\n",
    "export{x}from'./y.mjs';\n",
  ]) {
    assert.throws(() => assertBundle(leaked), /ESM statement leaked/, "leaked: " + leaked.trim());
  }
  for (const leaked of ["if (x) {}export const g = 2;\n", "function f(){}import {x} from './y.mjs';\n"]) {
    assert.throws(() => assertBundle(leaked), /ESM statement leaked/, "leaked: " + leaked.trim());
  }
  assert.throws(() => assertBundle("const u = import.meta.url;\n"), /import\.meta is unsupported/);
  assert.throws(() => assertBundle("const v = '__PKG_VERSION__';\n"), /unresolved version/);
  assert.equal(assertBundle("const ok = 1;\n"), "const ok = 1;\n");
});

test("build manifest names every src module exactly once", () => {
  const names = [SERVER_MODULE, ...BUILD_ORDER];
  assert.equal(new Set(names).size, names.length, "duplicate module in manifest");
  for (const f of names) assert.ok(readFileSync(join(root, "src", f), "utf8").length > 0, "empty module: " + f);
});

test("prep normalises line endings only; import lines and private names survive untouched", () => {
  const src = "#!/usr/bin/env node\r\nimport { thing } from \"./dep.mjs\";\r\nconst SORTS = 1; const bad = 2; const err = 3;\r\n";
  assert.equal(prep("x.mjs", src), "import { thing } from \"./dep.mjs\";\nconst SORTS = 1; const bad = 2; const err = 3;\n");
});

test("scoped modules allow duplicate private names and hoist node: builtins", () => {
  const sources = {
    "a.mjs": [
      "const SORTS = \"a.sort\";",
      "function bad() { return \"a.bad\"; }",
      "const err = (m) => \"a.err:\" + m;",
      "export const fromA = () => [SORTS, bad(), err(\"x\")].join(\"|\");",
      "",
    ].join("\n"),
    "b.mjs": [
      "import { fromA } from \"./a.mjs\";",
      "import { basename } from \"node:path\";",
      "const SORTS = \"b.sort\";",
      "function bad() { return \"b.bad\"; }",
      "const err = (m) => \"b.err:\" + m;",
      "export const fromB = () => [fromA(), SORTS, bad(), err(\"y\"), basename(\"/x/y.txt\")].join(\";\");",
      "",
    ].join("\n"),
    "server.mjs": "import { fromB } from \"./b.mjs\";\nconsole.log(fromB());\n",
  };
  const out = bundleFrom(sources, "9.9.9", { order: ["a.mjs", "b.mjs"], server: "server.mjs" });
  for (const marker of ["toolFn_", "CATALOG_SORTS", "GUIDE_CDN", "protocolFn_err"]) {
    assert.ok(!out.includes(marker), "rename marker leaked: " + marker);
  }
  assert.equal((out.match(/const SORTS = /g) || []).length, 2, "private SORTS declarations must both survive");
  const dir = mkdtempSync(join(tmpdir(), "aura-bundle-"));
  try {
    const file = join(dir, "fixture.cjs");
    writeFileSync(file, out);
    const run = spawnSync(process.execPath, [file], { encoding: "utf8" });
    assert.equal(run.status, 0, run.stderr);
    assert.equal(run.stdout.trim(), "a.sort|a.bad|a.err:x;b.sort;b.bad;b.err:y;y.txt");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("nested manifest paths are first-class and unlisted/missing nested modules fail loudly", () => {
  const dir = mkdtempSync(join(tmpdir(), "aura-manifest-"));
  try {
    const src = join(dir, "src");
    mkdirSync(join(src, "core"), { recursive: true });
    writeFileSync(join(src, "server.mjs"), "import { coreValue } from \"./core/value.mjs\";\nconsole.log(coreValue);\n");
    writeFileSync(join(src, "core", "value.mjs"), "export const coreValue = 7;\n");
    assert.equal(assertManifestComplete(src, { order: ["core/value.mjs"], server: "server.mjs" }), true);
    const out = bundleFrom(
      {
        "core/value.mjs": "export const coreValue = 7;\n",
        "server.mjs": "import { coreValue } from \"./core/value.mjs\";\nconsole.log(coreValue);\n",
      },
      "1.0.0",
      { order: ["core/value.mjs"], server: "server.mjs" }
    );
    assert.match(out, /\/\/ ---- core\/value\.mjs ----/);

    writeFileSync(join(src, "core", "unlisted.mjs"), "export const extra = 1;\n");
    assert.throws(() => assertManifestComplete(src, { order: ["core/value.mjs"], server: "server.mjs" }), /not in build manifest: core\/unlisted\.mjs/);
    rmSync(join(src, "core", "unlisted.mjs"));
    rmSync(join(src, "core", "value.mjs"));
    assert.throws(() => assertManifestComplete(src, { order: ["core/value.mjs"], server: "server.mjs" }), /missing source module\(s\): core\/value\.mjs/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("unsupported ESM forms fail the build instead of being rewritten", () => {
  const server = "console.log(1);\n";
  const cases = [
    ["import x from \"./a.mjs\";\n", /unsupported import form/],
    ["import * as ns from \"./a.mjs\";\n", /unsupported import form/],
    ["export { x } from \"./a.mjs\";\n", /unsupported export form/],
    ["export{x}from\"./a.mjs\";\n", /unsupported export form/],
    ["export*from\"./a.mjs\";\n", /unsupported export form/],
    ["export default 1;\n", /unsupported export form/],
    ["const x = 1; export { x as default };\n", /unsupported export form/],
    ["const x = 1; import { y } from \"./a.mjs\";\n", /unsupported import form/],
    ["const p = import(\"./a.mjs\");\n", /dynamic import is unsupported/],
    ["const p = import\n(\"./a.mjs\");\n", /dynamic import is unsupported/],
    ["const p = import /*x*/ (\"./a.mjs\");\n", /dynamic import is unsupported/],
    ["const p = import\n// note\n(\"./a.mjs\");\n", /dynamic import is unsupported/],
    ["const p = `${import(\"./a.mjs\")}`;\n", /dynamic import is unsupported/],
    ["export const a = 1; export const b = 2;\n", /trailing ESM after export/],
    ["export const a = 1; import { y } from \"./b.mjs\";\n", /trailing ESM after export/],
    ["export function f() {} export const g = 2;\n", /trailing ESM after export/],
    ["export function f(){}export const g = 2;\n", /trailing ESM after export/],
    ["if (true) {}export const g = 2;\n", /unsupported export form/],
    ["function f(){}import { x } from \"./b.mjs\";\n", /unsupported import form/],
    ["export const a = 1, b = 2;\n", /multiple declarators/],
    ["export const a = 1\n, b = 2;\n", /multiple declarators/],
    ["export const a = 1\n// note\n, b = 2;\n", /multiple declarators/],
    ["const x = a /*c*/ / import(\"./x.mjs\") / b;\n", /dynamic import is unsupported/],
    ["const x = a\n/ import(\"./x.mjs\") / b;\n", /dynamic import is unsupported/],
  ];
  for (const [body, pattern] of cases) {
    assert.throws(
      () => bundleFrom({ "a.mjs": body, "server.mjs": server }, "1.0.0", { order: ["a.mjs"], server: "server.mjs" }),
      pattern,
      "expected rejection for: " + body.trim()
    );
  }
  assert.throws(
    () => bundleFrom({ "a.mjs": "const x = 1;\nexport { x as default };\n", "server.mjs": server }, "1.0.0", { order: ["a.mjs"], server: "server.mjs" }),
    /default export is unsupported/
  );
  assert.throws(
    () => bundleFrom({ "b.mjs": "export const value = 1;\n", "a.mjs": "import { default as d } from \"./b.mjs\";\n", "server.mjs": server }, "1.0.0", { order: ["a.mjs", "b.mjs"], server: "server.mjs" }),
    /default import is unsupported/
  );
  assert.throws(
    () => bundleFrom({ "a.mjs": "export const x = 1;\nexport const x = 2;\n", "server.mjs": server }, "1.0.0", { order: ["a.mjs"], server: "server.mjs" }),
    /duplicate export 'x'/
  );
  assert.throws(
    () => bundleFrom({ "a.mjs": "import { b } from \"./b.mjs\";\nexport const a = b;\n", "b.mjs": "import { a } from \"./a.mjs\";\nexport const b = a;\n", "server.mjs": server }, "1.0.0", { order: ["a.mjs", "b.mjs"], server: "server.mjs" }),
    /circular import/
  );
  assert.throws(
    () => bundleFrom({ "a.mjs": "export const x = 1;\n", "server.mjs": "import { missing } from \"./nope.mjs\";\n" }, "1.0.0", { order: ["a.mjs"], server: "server.mjs" }),
    /imports missing module/
  );
  assert.throws(
    () => bundleFrom({ "a.mjs": "export const x = 1;\n", "server.mjs": "import { typo } from \"./a.mjs\";\n" }, "1.0.0", { order: ["a.mjs"], server: "server.mjs" }),
    /imports missing export 'typo' from a\.mjs/
  );
  assert.throws(
    () => bundleFrom({ "a.mjs": "export const x = 1;\n", "server.mjs": "import{typo}from\"./a.mjs\";\n" }, "1.0.0", { order: ["a.mjs"], server: "server.mjs" }),
    /imports missing export 'typo' from a\.mjs/
  );
  assert.throws(
    () => bundleFrom({ "a.mjs": "import { nope } from \"node:path\";\nexport const x = nope;\n", "server.mjs": server }, "1.0.0", { order: ["a.mjs"], server: "server.mjs" }),
    /imports missing builtin export 'nope' from node:path/
  );
  assert.throws(
    () => bundleFrom({ "a.mjs": "import { toString } from \"node:fs\";\nexport const x = toString;\n", "server.mjs": server }, "1.0.0", { order: ["a.mjs"], server: "server.mjs" }),
    /imports missing builtin export 'toString' from node:fs/
  );
});

test("ESM detection ignores strings, comments, regex and template text", () => {
  const body = [
    "export const marker = 'export const fake = 1; import { x } from \"./nope.mjs\";';",
    "export const paren = 'import(\"./a.mjs\")';",
    "export const legacy = /export const fake = 1/;",
    "export const obj = { export: 1, import: 2 };",
    "export const pair = [1, 2].join(\",\");",
    "export function multi() {",
    "  const tpl = `line one",
    "export const notAnExport = 1;",
    "import(\"./not-dynamic.mjs\")",
    "`;",
    "  return tpl.length + marker.length + paren.length + obj.export + legacy.source.length;",
    "}",
    "// export const commentOnly = 1;",
    "/* import(\"./a.mjs\") */",
    "",
  ].join("\n");
  const out = bundleFrom(
    {
      "a.mjs": body,
      "server.mjs": "import { multi, pair } from \"./a.mjs\";\nconsole.log(typeof multi, pair);\n",
    },
    "1.0.0",
    { order: ["a.mjs"], server: "server.mjs" }
  );
  assert.match(out, /export const notAnExport = 1;/);
  const dir = mkdtempSync(join(tmpdir(), "aura-bundle-lexical-"));
  try {
    const file = join(dir, "fixture.cjs");
    writeFileSync(file, out);
    const run = spawnSync(process.execPath, [file], { encoding: "utf8" });
    assert.equal(run.status, 0, run.stderr);
    assert.equal(run.stdout.trim(), "function 1,2");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("control-paren regex literals and template interpolation commas are not misclassified", () => {
  const sources = {
    "a.mjs": [
      "const a = 1;",
      "const b = 2;",
      "export const x = `${a, b}`;",
      "if (true) / export const fake = 1/.test(\"x\");",
      "if (true) / import(\"x\")/.test(\"x\");",
      "",
    ].join("\n"),
    "server.mjs": "import { x } from \"./a.mjs\";\nconsole.log(x);\n",
  };
  const out = bundleFrom(sources, "1.0.0", { order: ["a.mjs"], server: "server.mjs" });
  assert.doesNotThrow(() => new Script(out.replace(/^#![^\n]*\n/, "")));
  const dir = mkdtempSync(join(tmpdir(), "aura-bundle-regex-"));
  try {
    const file = join(dir, "fixture.cjs");
    writeFileSync(file, out);
    const run = spawnSync(process.execPath, [file], { encoding: "utf8" });
    assert.equal(run.status, 0, run.stderr);
    assert.equal(run.stdout.trim(), "2");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("unspaced named imports/exports bundle correctly", () => {
  const out = bundleFrom(
    {
      "a.mjs": "const value = 4;\nexport{value};\n",
      "server.mjs": "import{value}from\"./a.mjs\";\nconsole.log(value * 2);\n",
    },
    "1.0.0",
    { order: ["a.mjs"], server: "server.mjs" }
  );
  const dir = mkdtempSync(join(tmpdir(), "aura-bundle-unspaced-"));
  try {
    const file = join(dir, "fixture.cjs");
    writeFileSync(file, out);
    const run = spawnSync(process.execPath, [file], { encoding: "utf8" });
    assert.equal(run.status, 0, run.stderr);
    assert.equal(run.stdout.trim(), "8");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
