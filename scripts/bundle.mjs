// Module: bundle — deterministic source-to-bundle assembly shared by the
// build script and tests. The explicit BUILD_ORDER list is the build manifest:
// add a new src module here (or as SERVER_MODULE) or the build fails loudly.
// Each source module stays valid ESM; the bundler parses a bounded static
// named-import/export subset and wraps every module in its own closure so
// private names (SORTS, bad, err, ...) may repeat without renaming.
import { readdirSync, readFileSync } from "node:fs";
import { join, posix } from "node:path";

export const BUILD_ORDER = [
  "version-stamp.mjs",
  "config.mjs",
  "http.mjs",
  "catalog.mjs",
  "protocol.mjs",
  "guide.mjs",
  "icons.mjs",
  "version.mjs",
  "awards-core.mjs",
  "awards-annual.mjs",
  "reference-resolve.mjs",
  "awards-guard.mjs",
  "awards-parse.mjs",
  "awards-score.mjs",
  "awards-client.mjs",
  "awards-blueprint.mjs",
  "awards.mjs",
  "awards-index.mjs",
  "browser-cdp.mjs",
  "design-research.mjs",
  "motion-plan.mjs",
  "tool-validation.mjs",
  "tool-defs.mjs",
  "tools-catalog.mjs",
  "tools-design.mjs",
  "tools-platform.mjs",
  "tools-awards.mjs",
  "tools.mjs",
];
export const SERVER_MODULE = "server.mjs";

// Checkout line endings must never change the generated bundle. Normalise to
// LF before any concatenation so Windows CRLF and Linux/macOS LF builds match.
export function normalizeNewlines(src) {
  return String(src).replace(/\r\n?/g, "\n");
}

// Prep is deliberately tiny: line endings + shebang only. No import/export
// filtering and no identifier renames live here.
export function prep(name, src) {
  return normalizeNewlines(src).replace(/^#![^\n]*\n/, "");
}

function normalizePath(p) {
  const raw = String(p).replace(/\\/g, "/");
  if (!raw || raw.startsWith("/") || /^[A-Za-z]:/.test(raw)) {
    throw new Error("bundle: manifest path must be relative: " + p);
  }
  const norm = posix.normalize(raw);
  if (norm === ".." || norm.startsWith("../") || norm === ".") {
    throw new Error("bundle: manifest path escapes src/: " + p);
  }
  return norm.startsWith("./") ? norm.slice(2) : norm;
}

const IMPORT_RE = /^import\s*\{([^}]*)\}\s*from\s*["']([^"']+)["'];?\s*$/;
const EXPORT_FN_RE = /^export\s+(async\s+function|function|class)\s+([A-Za-z_$][\w$]*)\b/;
const EXPORT_DECL_RE = /^export\s+(const|let|var)\s+([A-Za-z_$][\w$]*)\b/;
const EXPORT_LIST_RE = /^export\s*\{([^}]*)\}\s*;?\s*$/;
const TRAILING_ESM_RE = /(?:^|[;{}\s])(?:import\b\s*(?:\{|\(|\*|["']|[A-Za-z_$][\w$]*\s+from\b)|export\b\s*(?:\{|\*|default\b|(?:const|let|var|function|class|async)\b))/;
const REGEX_KEYWORDS = new Set(["return", "throw", "case", "delete", "void", "typeof", "instanceof", "in", "of", "new", "yield", "await", "else", "do", "if", "while", "for", "with", "switch", "catch"]);
const CONTROL_PAREN_KEYWORDS = new Set(["if", "while", "for", "with", "switch", "catch"]);
const OBJECT_BRACE_KEYWORDS = new Set(["return", "throw", "yield", "await", "case", "delete", "void", "typeof", "in", "of", "new", "instanceof"]);
const REGEX_PUNCT = /[([{,;:=!?&|+\-*%^~<>/]/;
const VALUE_TOKENS = new Set(["w", "num", "str", "regex", ")", "]", "value"]);

// Lexical mask: comments and literal contents become spaces while code, quote
// and template delimiters and newlines stay at their original offsets. ESM
// and dynamic-import detection run on the mask so words inside strings,
// comments or template text are never mistaken for syntax. Comments and
// newlines are whitespace: they don't change the previous significant token,
// and control parentheses / block braces allow a following regex literal.
function maskSource(src) {
  const out = src.split("");
  const n = src.length;
  const blank = (from, to) => {
    for (let k = from; k < to && k < n; k++) {
      if (out[k] !== "\n" && out[k] !== "\r") out[k] = " ";
    }
  };
  function scan(i, stopOnBrace) {
    let prev = "";
    let lastWord = "";
    let braceDepth = 0;
    const parens = [];
    const braces = [];
    const regexAllowed = () =>
      prev === "" ||
      prev === "kw" ||
      prev === "ctl)" ||
      prev === "blk}" ||
      (prev.length === 1 && REGEX_PUNCT.test(prev));
    const braceIsObject = () => {
      if (prev === "kw") return OBJECT_BRACE_KEYWORDS.has(lastWord);
      if (prev.length === 1) return /[([,=:?+\-*%!&|^<>~]/.test(prev);
      return false;
    };
    while (i < n) {
      const ch = src[i];
      if (ch === "/" && src[i + 1] === "/") {
        const start = i;
        while (i < n && src[i] !== "\n") i++;
        blank(start, i);
        continue;
      }
      if (ch === "/" && src[i + 1] === "*") {
        const start = i;
        i += 2;
        while (i < n && !(src[i] === "*" && src[i + 1] === "/")) i++;
        i = Math.min(n, i + 2);
        blank(start, i);
        continue;
      }
      if (ch === '"' || ch === "'") {
        const quote = ch;
        i += 1;
        const contentStart = i;
        while (i < n) {
          if (src[i] === "\\") {
            i += 2;
            continue;
          }
          if (src[i] === quote) break;
          i++;
        }
        blank(contentStart, Math.min(i, n));
        if (i < n) i++;
        prev = "str";
        lastWord = "";
        continue;
      }
      if (ch === "`") {
        i += 1;
        while (i < n) {
          const c = src[i];
          if (c === "\\") {
            blank(i, Math.min(i + 2, n));
            i += 2;
            continue;
          }
          if (c === "`") {
            i += 1;
            break;
          }
          if (c === "$" && src[i + 1] === "{") {
            i += 2;
            i = scan(i, true);
            continue;
          }
          blank(i, i + 1);
          i++;
        }
        prev = "str";
        lastWord = "";
        continue;
      }
      if (ch === "/" && regexAllowed()) {
        const start = i;
        let j = i + 1;
        let inClass = false;
        let closed = false;
        while (j < n) {
          const c = src[j];
          if (c === "\n") break;
          if (c === "\\") {
            j += 2;
            continue;
          }
          if (c === "[") inClass = true;
          else if (c === "]") inClass = false;
          else if (c === "/" && !inClass) {
            j++;
            closed = true;
            break;
          }
          j++;
        }
        if (closed) {
          while (j < n && /[A-Za-z]/.test(src[j])) j++;
          blank(start, j);
          i = j;
          prev = "regex";
          lastWord = "";
          continue;
        }
      }
      if (/[A-Za-z_$]/.test(ch)) {
        const start = i;
        while (i < n && /[\w$]/.test(src[i])) i++;
        lastWord = src.slice(start, i);
        prev = REGEX_KEYWORDS.has(lastWord) ? "kw" : "w";
        continue;
      }
      if (/[0-9]/.test(ch)) {
        while (i < n && /[\w.]/.test(src[i])) i++;
        prev = "num";
        lastWord = "";
        continue;
      }
      if ((ch === "+" || ch === "-") && src[i + 1] === ch) {
        prev = VALUE_TOKENS.has(prev) ? "value" : "++";
        lastWord = "";
        i += 2;
        continue;
      }
      if (ch === "=" && src[i + 1] === ">") {
        prev = "=>";
        lastWord = "";
        i += 2;
        continue;
      }
      if (ch === "(") {
        parens.push(prev === "kw" && CONTROL_PAREN_KEYWORDS.has(lastWord));
        prev = ch;
        lastWord = "";
        i++;
        continue;
      }
      if (ch === ")") {
        prev = parens.pop() ? "ctl)" : ")";
        lastWord = "";
        i++;
        continue;
      }
      if (ch === "{") {
        braces.push(braceIsObject());
        braceDepth++;
        prev = ch;
        lastWord = "";
        i++;
        continue;
      }
      if (ch === "}") {
        if (stopOnBrace && braceDepth === 0) return i + 1;
        if (braceDepth > 0) braceDepth--;
        prev = braces.pop() === false ? "blk}" : "value";
        lastWord = "";
        i++;
        continue;
      }
      if (ch === " " || ch === "\t" || ch === "\n" || ch === "\r") {
        i++;
        continue;
      }
      prev = ch === "]" ? "value" : ch;
      lastWord = "";
      i++;
    }
    return i;
  }
  scan(0, false);
  return out.join("");
}

function hasTopLevelComma(maskedLine, startIndex) {
  let depth = 0;
  for (let i = startIndex; i < maskedLine.length; i++) {
    const ch = maskedLine[i];
    if (ch === "(" || ch === "[" || ch === "{") depth++;
    else if (ch === ")" || ch === "]" || ch === "}") depth = Math.max(0, depth - 1);
    else if (ch === "," && depth === 0) return true;
    else if (ch === ";" && depth === 0) return false;
  }
  return false;
}

function parseNamedList(raw, kind, moduleName) {
  const entries = raw.split(",").map((s) => s.trim()).filter(Boolean);
  if (!entries.length) throw new Error("bundle: empty " + kind + " list in " + moduleName);
  return entries.map((entry) => {
    const m = /^([A-Za-z_$][\w$]*)(?:\s+as\s+([A-Za-z_$][\w$]*))?$/.exec(entry);
    if (!m) throw new Error("bundle: unsupported " + kind + " specifier in " + moduleName + ": " + entry);
    if (m[1] === "default" || m[2] === "default") throw new Error("bundle: default " + kind + " is unsupported in " + moduleName + ": " + entry);
    return { first: m[1], second: m[2] || m[1] };
  });
}

function parseModule(name, src) {
  const text = prep(name, src);
  const masked = maskSource(text);
  if (/(?<![\w$.])import\s*\(/.test(masked)) {
    throw new Error("bundle: dynamic import is unsupported in " + name);
  }
  const lines = text.split("\n");
  const maskedLines = masked.split("\n");
  const imports = [];
  const exportsMap = new Map();
  const body = [];
  const addExport = (exported, local) => {
    if (exported === "default") throw new Error("bundle: default export is unsupported in " + name);
    if (exportsMap.has(exported)) throw new Error("bundle: duplicate export '" + exported + "' in " + name);
    exportsMap.set(exported, local);
  };

  for (let idx = 0; idx < lines.length; idx++) {
    const line = lines[idx];
    const maskedLine = maskedLines[idx];
    const mtrim = maskedLine.trimStart();
    const trimmed = line.trimStart();
    const indent = line.slice(0, line.length - trimmed.length);
    if (/^import\b/.test(mtrim)) {
      const m = IMPORT_RE.exec(trimmed);
      if (!m) throw new Error("bundle: unsupported import form in " + name + ": " + trimmed.slice(0, 120));
      const specs = parseNamedList(m[1], "import", name).map((s) => ({ imported: s.first, local: s.second }));
      imports.push({ source: m[2], specs });
      body.push("");
      continue;
    }
    if (/^export\b/.test(mtrim)) {
      let m;
      if ((m = EXPORT_LIST_RE.exec(trimmed))) {
        for (const s of parseNamedList(m[1], "export", name)) addExport(s.second, s.first);
        body.push("");
        continue;
      }
      if ((m = EXPORT_FN_RE.exec(trimmed)) || (m = EXPORT_DECL_RE.exec(trimmed))) {
        addExport(m[2], m[2]);
        const maskedRest = maskedLine.replace(/^(\s*)export\s+/, "$1");
        if (m[1] === "const" || m[1] === "let" || m[1] === "var") {
          let next = idx + 1;
          while (next < maskedLines.length && maskedLines[next].trim() === "") next++;
          if (hasTopLevelComma(maskedLine, indent.length + m[0].length) || (next < maskedLines.length && maskedLines[next].trimStart().startsWith(","))) {
            throw new Error("bundle: multiple declarators in one export are unsupported in " + name + ": " + trimmed.slice(0, 120));
          }
        }
        if (TRAILING_ESM_RE.test(maskedRest)) {
          throw new Error("bundle: unsupported trailing ESM after export in " + name + ": " + trimmed.slice(0, 120));
        }
        body.push(indent + trimmed.replace(/^export\s+/, ""));
        continue;
      }
      throw new Error("bundle: unsupported export form in " + name + ": " + trimmed.slice(0, 120));
    }
    if (TRAILING_ESM_RE.test(maskedLine)) {
      const isImport = /(?:^|[;{}\s])import\b/.test(maskedLine);
      throw new Error("bundle: unsupported " + (isImport ? "import" : "export") + " form in " + name + ": " + trimmed.slice(0, 120));
    }
    body.push(line);
  }

  return { name, imports, exportsMap, body: body.join("\n") };
}

function resolveImport(from, spec) {
  if (spec.startsWith("node:")) return { builtin: spec };
  if (!spec.startsWith("./") && !spec.startsWith("../")) {
    throw new Error("bundle: unsupported import specifier '" + spec + "' in " + from + " (only named relative and node: imports)");
  }
  const target = posix.normalize(posix.join(posix.dirname(from), spec));
  if (!target || target === ".." || target.startsWith("../") || posix.isAbsolute(target)) {
    throw new Error("bundle: import '" + spec + "' in " + from + " escapes src/");
  }
  return { module: target };
}

function listMjs(dir, prefix = "", out = []) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const rel = prefix ? prefix + "/" + entry.name : entry.name;
    if (entry.isDirectory()) listMjs(join(dir, entry.name), rel, out);
    else if (entry.isFile() && entry.name.endsWith(".mjs")) out.push(rel);
  }
  return out;
}

// Fail the build if a src module exists that the manifest does not name, or if
// the manifest names a file that is gone. Scans src/ recursively so nested
// module paths are first-class. This prevents a silent "forgot to bundle the
// new module" release.
export function assertManifestComplete(srcDir, options = {}) {
  const order = (options.order || BUILD_ORDER).map(normalizePath);
  const server = normalizePath(options.server || SERVER_MODULE);
  const knownList = [server, ...order];
  if (new Set(knownList).size !== knownList.length) throw new Error("bundle: duplicate module in manifest");
  const known = new Set(knownList);
  const onDisk = listMjs(srcDir).map((f) => f.replace(/\\/g, "/"));
  const onDiskSet = new Set(onDisk);
  const unlisted = [...onDiskSet].filter((f) => !known.has(f)).sort();
  const absent = knownList.filter((f) => !onDiskSet.has(f)).sort();
  if (unlisted.length) throw new Error("bundle: src module(s) not in build manifest: " + unlisted.join(", ") + " — add to BUILD_ORDER or SERVER_MODULE");
  if (absent.length) throw new Error("bundle: build manifest names missing source module(s): " + absent.join(", "));
  return true;
}

export function assertBundle(out) {
  const masked = maskSource(out);
  const esm = masked.split("\n").filter((l) => /^\s*(?:import|export)\b/.test(l) || TRAILING_ESM_RE.test(l));
  if (esm.length) throw new Error("bundle: ESM statement leaked into dist: " + esm[0].trim().slice(0, 100));
  if (/(?<![\w$.])import\.meta\b/.test(masked)) throw new Error("bundle: import.meta is unsupported in the plain bundle");
  if (out.includes("__PKG_VERSION__")) throw new Error("bundle: unresolved version placeholder");
  return out;
}

function compileModule(name, mod, resolvedImports, moduleVar) {
  const importLines = resolvedImports.map(({ imp, targetVar }) => {
    const props = imp.specs
      .map((s) => (s.imported === s.local ? s.imported : s.imported + ": " + s.local))
      .join(", ");
    return "const { " + props + " } = " + targetVar + ";";
  });
  const exportEntries = [...mod.exportsMap.entries()]
    .map(([exported, local]) => (exported === local ? exported : exported + ": " + local))
    .join(", ");
  return (
    "// ---- " + name + " ----\n" +
    "const " + moduleVar + " = (() => {\n" +
    (importLines.length ? importLines.join("\n") + "\n" : "") +
    mod.body +
    "\nreturn { " + exportEntries + " };\n" +
    "})();\n"
  );
}

// Pure assembly seam: sources is a filename -> text map. Tests use this to
// prove CRLF and LF checkouts produce byte-identical bundles and to supply
// fixture modules (including nested paths via options.order/options.server).
export function bundleFrom(sources, version, options = {}) {
  const order = (options.order || BUILD_ORDER).map(normalizePath);
  const serverName = normalizePath(options.server || SERVER_MODULE);
  const stamp = typeof version === "string" && version ? version : "__PKG_VERSION__";

  if (new Set([serverName, ...order]).size !== [serverName, ...order].length) {
    throw new Error("bundle: duplicate module in manifest");
  }
  const sourceMap = new Map();
  for (const [key, value] of Object.entries(sources || {})) {
    const norm = normalizePath(key);
    if (sourceMap.has(norm)) throw new Error("bundle: duplicate source module " + norm);
    if (typeof value !== "string") throw new Error("bundle: source module " + norm + " is not text");
    sourceMap.set(norm, value);
  }
  for (const name of [serverName, ...order]) {
    if (!sourceMap.has(name)) throw new Error("bundle: missing source module " + name);
  }

  const parsed = new Map();
  for (const name of order) parsed.set(name, parseModule(name, sourceMap.get(name)));
  const serverMod = parseModule(serverName, sourceMap.get(serverName));

  const builtinIds = new Map();
  function builtinId(spec) {
    if (!builtinIds.has(spec)) builtinIds.set(spec, "__aura_builtin_" + builtinIds.size);
    return builtinIds.get(spec);
  }

  // Resolve imports and topologically order modules by their dependencies.
  const resolved = new Map();
  const visiting = new Set();
  const done = new Set();
  const ordered = [];
  const builtinCache = new Map();
  const builtinModule = (name, spec) => {
    if (!builtinCache.has(spec)) {
      const get = process.getBuiltinModule;
      if (typeof get !== "function") {
        throw new Error("bundle: process.getBuiltinModule (Node >= 22.3) is required to validate '" + spec + "' imported by " + name);
      }
      let value;
      try {
        value = get.call(process, spec);
      } catch {
        value = null;
      }
      if (!value) throw new Error("bundle: module " + name + " imports unknown node builtin '" + spec + "'");
      builtinCache.set(spec, value);
    }
    return builtinCache.get(spec);
  };
  const resolveModuleImports = (name, mod) => {
    const list = mod.imports.map((imp) => {
      const target = resolveImport(name, imp.source);
      if (target.module) {
        if (target.module === serverName) throw new Error("bundle: module " + name + " must not import server " + serverName);
        if (!parsed.has(target.module)) {
          throw new Error("bundle: module " + name + " imports missing module " + target.module);
        }
        const targetExports = parsed.get(target.module).exportsMap;
        for (const spec of imp.specs) {
          if (!targetExports.has(spec.imported)) {
            throw new Error("bundle: module " + name + " imports missing export '" + spec.imported + "' from " + target.module);
          }
        }
      } else if (target.builtin) {
        const exportsObj = builtinModule(name, target.builtin);
        for (const spec of imp.specs) {
          if (!Object.prototype.hasOwnProperty.call(exportsObj, spec.imported)) {
            throw new Error("bundle: module " + name + " imports missing builtin export '" + spec.imported + "' from " + target.builtin);
          }
        }
      }
      return { imp, target };
    });
    resolved.set(name, list);
    return list;
  };
  const visit = (name) => {
    if (done.has(name)) return;
    if (visiting.has(name)) throw new Error("bundle: circular import involving " + name);
    visiting.add(name);
    const mod = parsed.get(name);
    const list = resolveModuleImports(name, mod);
    for (const { target } of list) {
      if (target.module) visit(target.module);
    }
    visiting.delete(name);
    done.add(name);
    ordered.push(name);
  };
  for (const name of order) visit(name);
  const serverResolved = resolveModuleImports(serverName, serverMod);
  for (const { target } of serverResolved) {
    if (target.module && !done.has(target.module)) visit(target.module);
  }

  const moduleVars = new Map();
  ordered.forEach((name, index) => moduleVars.set(name, "__aura_m" + index));
  const serverVar = "__aura_server";

  // Resolve every import target (including builtin ids) before emitting the
  // prelude so hoisted builtin declarations exist for the whole bundle.
  const compiledImports = new Map();
  for (const name of ordered) {
    compiledImports.set(
      name,
      resolved.get(name).map(({ imp, target }) => ({
        imp,
        targetVar: target.builtin ? builtinId(target.builtin) : moduleVars.get(target.module),
      }))
    );
  }
  const serverImports = serverResolved.map(({ imp, target }) => ({
    imp,
    targetVar: target.builtin ? builtinId(target.builtin) : moduleVars.get(target.module),
  }));

  let out = "#!/usr/bin/env node\n// aura-components-mcp v" + stamp + " — bundled (zero deps). Built by swastiksingh-dev.\n";
  out += "const __AURA_BUILD_VERSION__ = " + JSON.stringify(stamp) + ";\n";
  if (builtinIds.size) {
    for (const [spec, id] of builtinIds) {
      out += "const " + id + " = process.getBuiltinModule(" + JSON.stringify(spec) + ");\n";
    }
  }

  for (const name of ordered) {
    out += "\n" + compileModule(name, parsed.get(name), compiledImports.get(name), moduleVars.get(name));
  }

  const serverImportLines = serverImports.map(({ imp, targetVar }) => {
    const props = imp.specs
      .map((s) => (s.imported === s.local ? s.imported : s.imported + ": " + s.local))
      .join(", ");
    return "const { " + props + " } = " + targetVar + ";";
  });
  out += "\n// ---- " + serverName + " (main) ----\n";
  out += "const " + serverVar + " = (() => {\n";
  if (serverImportLines.length) out += serverImportLines.join("\n") + "\n";
  out += serverMod.body + "\n})();\n";

  return assertBundle(out);
}

export function bundleSource({ root, version, order, server } = {}) {
  const useOrder = order || BUILD_ORDER;
  const useServer = server || SERVER_MODULE;
  assertManifestComplete(join(root, "src"), { order: useOrder, server: useServer });
  const sources = {};
  for (const f of [useServer, ...useOrder]) {
    const norm = normalizePath(f);
    sources[norm] = readFileSync(join(root, "src", norm), "utf8");
  }
  return bundleFrom(sources, version, { order: useOrder, server: useServer });
}
