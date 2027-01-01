// Module: tools ? thin tool-family registry. Each family owns its handlers;
// shared argument validation lives in tool-validation and the stable contract
// in tool-defs. Award wiring defaults to the canonical in-memory index.
import { createMemoryAwardIndex } from './awards-index.mjs';
import { catalogHandlers } from './tools-catalog.mjs';
import { designHandlers } from './tools-design.mjs';
import { platformHandlers } from './tools-platform.mjs';
import { awardHandlers } from './tools-awards.mjs';
import { TOOL_DEFS } from './tool-defs.mjs';
export { TOOL_DEFS };

export function createHandlers(catalog, icons, version, awardDeps) {
  // Automatic update notice: every aura_status carries the cached version
  // verdict (hourly npm re-check), so agents learn about updates unprompted.
  const versionNote = async () => {
    try {
      if (version && typeof version.getVersion === "function") return await version.getVersion();
    } catch { /* status must never fail on version check */ }
    return null;
  };
  // Award subsystem deps (optional for old callers): client (live fetch),
  // index (persistent JSON store), browser (native CDP). Missing pieces stay
  // honest: local-empty results + unavailable notes, never invented data.
  const awardClient = (awardDeps && awardDeps.awardClient) || null;
  const awardBrowser = (awardDeps && awardDeps.browser) || null;
  const awardIndex = (awardDeps && awardDeps.awardIndex) || createMemoryAwardIndex();
  return {
    ...catalogHandlers({ catalog, versionNote }),
    ...designHandlers(),
    ...platformHandlers({ icons, version }),
    ...awardHandlers({ catalog, awardIndex, awardClient, awardBrowser }),
  };
}
