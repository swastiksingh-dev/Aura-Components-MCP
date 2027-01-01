// Module: version-stamp — package version for direct source execution and the
// generated bundle. The bundler prelude defines __AURA_BUILD_VERSION__ (build
// guard rejects an unresolved version placeholder); direct ESM discovers the
// repo package.json from the running script so the bundle stays parse-compatible
// as a plain script.
function readPackageVersion() {
  const g = process.getBuiltinModule;
  if (typeof g !== "function") return "0.0.0-dev";
  const fs = g("node:fs");
  const path = g("node:path");
  let dir = path.dirname(path.resolve(process.argv[1] || "package.json"));
  for (let depth = 0; depth < 8; depth++) {
    try {
      const pkg = JSON.parse(fs.readFileSync(path.join(dir, "package.json"), "utf8"));
      if (pkg && pkg.name === "aura-components-mcp" && typeof pkg.version === "string") return pkg.version;
    } catch { /* keep walking up */ }
    const parent = path.dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }
  return "0.0.0-dev";
}
export const PKG_VERSION = (() => {
  if (typeof __AURA_BUILD_VERSION__ === "string") return __AURA_BUILD_VERSION__;
  try { return readPackageVersion(); } catch { return "0.0.0-dev"; }
})();
