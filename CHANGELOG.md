# Changelog

All notable changes to `aura-components-mcp`.

## [2.5.0] - 2026-12-31

**2.5.0** is published on npm, released together with GitHub.

- Evidence integrity: shared Aura/Awwwards reference resolver (ids, slugs, URLs, explicit `aura:`/`awwwards:` prefixes), blueprint accepts 1-5 mixed references with per-reference resolution reports, cached full detail snapshots reused when live Awwwards is blocked, unresolved Aura component refs rejected with actionable `BAD_ARGS` (no fabricated Awwwards URLs), and blueprint JSON spec v2 for typed mixed references.
- Awwwards fallback: `awardClient.getAwardJson` and the official read-only Annual Awards API (`/api/annual/categories` + `/api/annual/nominees/sites/<id>`) back `aura_award_index` refresh/resume/rebuild in bounded resumable batches when the HTML listing returns HTTP 403/429; `new_winners` fallback is explicitly scoped (`annual-site-of-the-year`), bounded, keeps HTML baselines intact, and never labels annual nominees as SOTW/SOTD winners. A custom honest `aura-components-mcp/<version>` UA was accepted by Awwwards in live checks on 2026-12-31 (a browser-like UA received HTTP 403). Fixed the `stale` NaN timestamp comparison.
- Output/catalog: stripped signed Supabase avatar URLs from author profiles and shaped rows; author/snippet fetches run in parallel; default catalogue cache TTL 300s to reduce repeated-query variance; cached award details answer immediately and static motion scans are capped at 2.5s.
- `aura_docs_check`: honest static heuristic with `needs-update|review|unverified|current` verdicts (`current` only with `docs_note` evidence), concrete GSAP/ScrollTrigger, Tailwind, Lenis and Iconify findings with sources, provenance and `next_step` to `aura_docs_plan`/Context7.
- Update reminders: `aura_status`/`aura_version` now return `should_notify_user`, `user_message`, `repo_url`, `star_url`, `data_transferred:false`, `update_scope` and a privacy note when npm's published main release is newer — the agent should tell the user to update, link GitHub improvements, and invite a star. Only an hourly public npm version GET; no usage or personal data transferred; compares the published main release, not branches/forks.
- Documentation: concise HTML README with icon labels, kbd chips, a collapsible 19-version changelog, official website link, the user-provided banner and logo (`assets/banner-rounded.png`, `assets/logo.png`), new generated workflow/highlights illustrations (`assets/readme-workflow.png`, `assets/readme-highlights.png`) and animated `assets/aura-mcp-demo.gif`; an ethics/disclaimer/before-use section, compact SETUP/llms updates, removal of the local `docs/` folder and unused launch/scratch/debug files; package ships runtime `dist/`, core docs and README assets.

## [2.0.1] — 2026-11-24

Patch release following v2.0.0 (git tag `v2.0.0` at `1f69419`). Published on
npm as `latest`; registry metadata records `gitHead` `b5d7908`.

### Changed

- Bumped package version from 2.0.0 to 2.0.1 and rebuilt `dist/server.js` with
  the 2.0.1 version stamp (`fda7b60`).
- Updated `test/docs-release.test.mjs` to expect package version 2.0.1
  (`b5d7908`).

### Documentation (post-publish branch updates)

- Redesigned the README with an HTML layout and INSANE0777 / Awwwards-mcp
  credit, and added `assets/awwwards-mcp-logo.png` and
  `assets/awwwards-mcp-logo-dark.png` to the npm file allowlist (`386047f`).
  This landed after the npm 2.0.1 publish.
- Reconciled README, SETUP, release notes, launch handoff, and progress records
  with the published 2.0.1 state; `test/docs-release.test.mjs` now guards those
  facts (working tree).

## [2.0.0] — 2026-11-24

v2.0 release. The `v2.0.0` git tag points at `1f69419`. Historical local
planning records were removed in the Unreleased documentation cleanup.

### Added

- Design Contract planning, curated provenance-linked research cards, motion
  planning and evidence, and bounded responsive viewport audits.
- A README launch banner (`assets/banner.png`) and a typographic launch video
  teaser clip (`assets/launch.mp4`), plus package-facing v2 documentation.

### Changed

- Removed the five `aura_inspo_*` mapper tools; use catalogue/reference search,
  `aura_diff`, and `aura_scaffold_page` instead.
- The published v2.0 package included docs, architecture notes and the README
  banner. It remains zero-runtime-dependency and requires Node >=22. The teaser
  clip was linked from the README but was not shipped in the tarball.

## [2.0.0] — v2 foundation (Session 1)

No public tool added or removed; no dependency added. This pass establishes the
v2 engineering baseline and fixes confirmed defects.

### Fixed

- `aura_design_blueprint` no longer loses every catalogue match when the
  `dark`/`light` theme word appears only in `visualDirection` (the matcher
  tested `goal + visualDirection` but dereferenced `goal.match(...)`, which is
  null in that case).
- Component rows without a valid slug no longer produce
  `https://www.aura.build/component/undefined`; they fall back to the catalogue
  search URL for their title.
- `aura_status` now exposes `assets_free` and `assets_pro` alongside the
  upstream `assets` total, with a `counts_note` explaining the split. At the
  Session 1 baseline all 30,688 assets were free; the split is now explicit
  rather than implied.
- Award index locking uses exclusive create (`wx`) instead of an
  `existsSync` + write check, closing the cross-process read-then-write window.
  Busy and stale-lock behaviour is unchanged.

### Build

- `scripts/bundle.mjs` owns assembly, LF normalisation, manifest completeness
  and bundle guardrails. `scripts/build.mjs` only writes files.
- Builds are now byte-identical from LF and CRLF checkouts, and
  `test/build.test.mjs` fails if `dist/server.js` is stale.
- `SETUP.md` and `llms.txt` version strings aligned to v1.7.3.

### Documentation and packaging (Session 1 baseline)

- Reconciled the README and setup guide with the current 35-tool working tree,
  Node >=22 package engine, optional-browser boundaries, licensing, and evidence
  limitations. Current catalogue totals are queried at runtime rather than
  copied into marketing text.
- Added the v2 contract documentation and original brand source/preview to the
  npm package file allowlist. At the Session 1 baseline, package version
  remained 1.7.3.

## [1.7.3] — 2026-10-18

Hardening pass over the six award tools and shared infrastructure. No public
tool/contract changes, no new dependencies. Test suite: 275 hermetic
(226 before + 49 new) + 45 live checks green.

### Security

- Fixed `awardParseIpv6` compressed-form (`::`) fill count: every compressed
  IPv6 was classified invalid, which mis-blocked public AAAA/dual-stack hosts
  and broke `[::1]` under `allowLocal`. Classification now matches the literal
  ranges (`::1` loopback, `fe80::/10`, `fc00::/7`, …), and `[::ffff:127.0.0.1]`
  counts as loopback while mapped private/link-local/metadata addresses stay
  blocked.
- All award HTML fetches (search, inspect, index crawl, static audit) run
  through one guarded client: scheme + literal host policy, bounded best-effort
  DNS check (positive-blocking only, ~1.5 s cap), redirect targets re-validated,
  streamed body size cap (`/exceeds/`), 404 → `NOT_FOUND`, 429 → no retry.

### Fixed

- `aura_award_index` lifecycle: `rebuild` continues an unfinished same-plan
  cycle and starts a new cycle only after completion; `resume` finishes
  pending work and then returns an explicit complete no-op; `refresh` starts a
  new cycle only after lock acquisition; `maxPages` (1–20) is enforced inside
  the index layer as a per-call fetch budget.
- `new_winners` drift guard: an empty/failed upstream listing returns
  `degraded: true` + parser stamp and never overwrites a non-empty baseline;
  filtered-empty listings never count as empty; a genuinely empty but
  understood listing on a fresh index seeds an explicit empty baseline.
- Watches: `kind:"url"` records normalize canonical `/sites/<slug>` URLs or
  bare slugs; legacy raw-URL records still match at check time and
  `watch_remove` accepts either form.
- Browser flows: after navigation settles the page URL is re-checked
  (`location.href`, http(s) only); blocked/non-http(s) targets abort with
  `UNSUPPORTED_OPERATION` + `blockedUrl` instead of reading page state.
- Artifact honesty: `capture` reports `artifactPath` only when the file was
  actually written (`artifactNote` otherwise) and prunes old temp captures
  (newest 20 kept) with a `retentionNote`; `recordFrames` prunes
  `aura-motion-*` dirs older than 24 h; `encodeWebm` validates frames first
  and reports `framesUsed`.
- `aura_design_blueprint` confidence gains its motion point only from recorded
  motion studies (`motionRecorded: true`) — static markup cues never raise it.
- `aura_visual_audit` capture/motion rethrow `BROWSER_UNAVAILABLE` /
  `UNSUPPORTED_OPERATION` instead of degrading to static estimates (browserless
  modes still degrade, with `fallbackFrom`/`fallbackWhy`).

### Tests

- 6 new hermetic suites (49 checks): URL/IPv6 security matrix, bounded client
  limits, index lifecycle (resume/refresh/lock), watch normalization, output
  quality (confidence/notes/fragments), artifact retention + `encodeWebm`
  validation. 275 hermetic total, all green.

## [1.7.2] — 2026-10-15

35 tools: the six award-intelligence tools below join the 29 catalogue tools
in the published package (no new npm dependencies).

### Added — award-website intelligence (6 new MCP tools, 29 → 35)

- `aura_award_search` (`sites`/`categories`/`elements`/`motion`): ranked
  Awwwards references with preview links and match reasons, real taxonomy
  from the index/source (never invented counts), element-gallery search, and
  stored-motion search with empty-corpus vs zero-match distinguished.
- `aura_award_inspect`
  (`site_details`/`site_elements`/`element`/`compare_sites`): source-backed
  design DNA (palette, technologies, elements, awards, score), element media
  URLs with attribution, and 2–3-site comparisons that mark missing fields as
  unknown evidence, never negative proof.
- `aura_design_blueprint`: goal + 2–5 refs → Markdown brief plus versioned
  JSON (`spec.version: 1`), mapped to real free Aura components/systems
  (free-only enforced, catalogue failures reported as unavailable evidence).
  Original plans only — never copied third-party source.
- `aura_visual_audit` (`capture`/`structure`/`compare`): real browser
  screenshots and live-DOM band maps when Chrome is present; labeled
  `static-html` estimates otherwise; reference-vs-build mismatch reports
  without pixel-perfect claims. Loopback only with `allowLocal: true`.
- `aura_motion_study` (`inspect`/`record`/`search`): live runtime scans
  (libraries, easing vocab, scroll model, ScrollTrigger counts), bounded
  frame studies (2–16 frames, ≤30s), `.webm` only when a system ffmpeg
  exists — otherwise frame JPEGs plus an honest hint.
- `aura_award_index`
  (`status`/`rebuild`/`resume`/`refresh`/`new_winners`/`watch_add`/`watch_list`/`watch_remove`):
  file-based JSON index in `~/.aura-mcp/awards` (override
  `AURA_AWARDS_DIR`): atomic writes, schema versioning, corrupt quarantine
  + recovery, stale-lock single-writer, resume checkpoints, bounded growth
  (5000 sites/5000 elements/200 motion), winner baselines with seed-then-delta,
  studio/tag/url watches. Polite ~1 req/s crawl, bounded `maxPages` per call
  (default 5, max 20). Nothing crawls automatically on server startup.

### Fixed — field-report pass (12 issues, P0–P2)

- CDP attach uses `/json/list` page targets instead of browser-endpoint
  `Target.createTarget` (which hangs on several headless builds); every setup
  failure normalizes to `BROWSER_UNAVAILABLE` with per-operation fallback
  guidance. Fixed a worse latent bug the tests caught: the CDP response
  handler was never installed on setter-only transports, so *every* command
  would have timed out even against a healthy browser.
- `aura_visual_audit` degrades any live-dom failure to labeled `static-html`
  estimates (`fallbackFrom`/`fallbackWhy`); local builds audit directly from
  `file://`/local paths with `allowLocal:true` (`source:local-file`);
  `capture` of a file path errors with serve-it guidance.
- `aura_design_blueprint` queries the catalogue once per proposed section
  (up to 12 slim matches, sections covered reported), always emits
  `## Evidence gaps` (motion/structure/catalogue), and synthesizes goal-named
  hexes as `proposed` palette tokens against observed luminance bands.
- Search relevance: design-vocabulary aliases (`glassy`→`glassmorphism`,
  `3d`→`webgl`, …) + `theme:dark/light` tag boost; reasons name the query
  word; zero-token rows still score 0 (honest-empty preserved).
- Catalogue matcher stems inflections (`glassy`→`glass`, plural→singular) in
  both ranking and the refusal gate — `features glass bento` style queries
  stop dead-ending while nonsense queries still refuse honestly.
- Empty Technologies sections backfill from listing tags, labeled
  `technologiesInferred:true` with evidence note.
- `compare_sites` adds fuzzy element-keyword overlap, per-site luminance
  bands, and `directionHints`.
- `categories` honors `limit`/`offset` (`filtersTotal` disclosed); every
  search response carries `source` + `corpusNote` documenting the
  seed-once-then-local rule.

### Polish — deep-module cleanup (skill 16-codebase-design)

- Removed dead surface: unused `awardNormalizeUrl`, `AWARD_ELEMENT_CATS`,
  `AWARD_SCORE_VERSION` exports and seven unreferenced names from the
  `tools.mjs` import lists.
- One section list: `AWARD_SECTIONS` is the single source both the blueprint
  handler and builder share (was duplicated verbatim).
- Static-cue rendering moved next to its data shape (`awardStaticSummary`);
  the handler just maps it. Tautological test assertion replaced with real
  ones (no `total` key; `filtersTotal` consistency).

### Fixed — refusal gate, hex tokens, static motion, fallback evidence

- Refusal gate judges the global best row, not the first: theme-first
  ordering re-ranks but can no longer let a 0-hit leader veto matching rows
  below it; `fallback_score` refreshes to the best row. Empty means zero rows
  matched, honestly.
- Scaffold discloses `system_note` when no design system matches instead of
  shipping silent empty `tokens_css`.
- Hex codes (`#0a0a0b`, bare 6-hex with a digit) are excluded from catalogue
  search tokens — titles never contain them, so they poisoned overlap counts
  and emptied scaffolds. Real words (`red`, `face`, `decade`) are kept via a
  digit rule. Goals with hexes now match instead of refusing.
- `site_details` returns browserless motion evidence: `motion_static`
  (library scripts, keyframe/transition counts, scroll cues, canvases,
  `prefers-reduced-motion` — all labeled static-markup, never runtime) plus
  a runtime-visible `ideas_contract`. Blueprints cite static cues when no
  study is recorded; confidence still requires recorded evidence.
- Blueprint matches record `matchEvidence.fallback` and the markdown marks
  `(via fallback …)` rows; `search_all` fallback flags stay per-surface
  (regression-locked). Technologies section titles tolerate `&amp;`.

### Fixed — PostgREST escaping, ideas contract, evidence-scored confidence

- Goals containing `#`, `(`, `)`, `"`, `'`, `%`, `,` no longer crash
  catalogue queries (PGRST100): `ilike` values percent-encode significant
  chars while `*` wildcards survive, and `eq`/`in`/`neq` id/slug filters use
  the same hardened encoder. Matching is preserved (server-side decode).
- `site_details ideas` contract: 0–6 by evidence, 1 on thin evidence is
  valid, every entry `status:suggested` with an observed `basis`.
- Blueprint `confidence` is evidence-scored (usable refs + matched sections
  + recorded motion + measured structure + fully-parsed tech → low …
  low-medium … medium … high, with `confidenceWhy`).

- `aura_design_blueprint` details (≤5 refs), all 9 section queries, `compare`
  refs, and `includeStructure` targets now fetch concurrently (order
  preserved; award client still spaces requests 1/s; `NOT_FOUND` still
  throws). `search{full:true}` enriches max 5 hits with disclosure.
- Search hits carry tag-derived `try_for` cues; `site_details` carries
  rule-based `ideas` (every one `status:suggested` + evidence `basis`).
- Blueprints return executable `next_calls` (`aura_get_component`,
  `aura_scaffold_page`, `aura_motion_study`) built only from gathered
  ids/urls, plus paste-ready `:root` tokens (`spec.tokens_css`).

- `aura_award_search{mode:elements}` no longer crashes in `dist`: the build
  renamer rewrote `Array.sort(` into `.toolFn_sort(` (src tests stayed green,
  only the bundle crashed). The renamer now excludes `.`-prefixed method
  calls; a dist-level test (renamer assertion + bundled-server elements
  smoke) guards it.
- Weak-consensus blueprints fill from human-grade editorial picks (<3
  section matches → `editorial:true` matches + disclosure) instead of
  shipping a 1-match brief.
- `compare_sites` canonicalizes technology families (`WebGL`≈`Three.js`,
  `GSAP`≈`GreenSock`) for overlap + hints; raw per-site values stay verbatim.
- Browser-less environments get more than an error code: motion errors carry
  a generic (explicitly unobserved) motion plan; dead-server + dead-browser
  audits name both fixes (serve the build / pass the file); Chrome launches
  with `--no-sandbox` for Windows admin shells.

### Zero-dependency behavior

- No new npm dependencies (`package.json` gains none). New modules use only
  Node builtins via `process.getBuiltinModule` (works in source and in the
  concatenated `dist` bundle, which stays `import`-free): `fetch`,
  global `WebSocket` for CDP, `node:fs`/`path`/`os`/`child_process`.
- Optional system programs only: Chrome/Chromium (`AURA_CHROME_PATH`) for
  live capture/structure/motion; ffmpeg (`AURA_FFMPEG_PATH`) for `.webm`
  encoding. Core search/index/blueprint work without either; absence yields
  `BROWSER_UNAVAILABLE` + setup guidance, never fake output.

### Security

- URL safety on every browser/capture path: http(s) only, no credentials,
  private/cloud-metadata hosts blocked unless `allowLocal: true`, redirect
  hosts revalidated against the award allowlist.
- Award fetching only touches `www.awwwards.com` / `assets.awwwards.com`;
  markup-derived URLs are never followed as trusted.
- Bounded everything: 10s page timeout, 2MB response cap, one transient
  retry (blocks never retried), CDP command timeouts, temp-profile cleanup,
  child-process termination, no secrets in errors.

### Tests

- 66 new hermetic tests (no network, no browser): `test/awards.test.mjs`
  (21: parsers, ranking, client errors), `test/awards-index.test.mjs` (15:
  lifecycle, locks, corruption, winners, watches), `test/browser-cdp.test.mjs`
  (14: CDP framing, bands, motion reduce, honest unavailability),
  `test/award-tools.test.mjs` (16: 35-tool registry, JSON-RPC dispatch,
  blueprint honesty, error mapping). Full suite: 188 tests.
- `scripts/verify.mjs`: 38 live checks + 6 award validation checks (43 total).

## [1.7.1] — hardening release (published)

Bug-fix release, no new tools. Central free-only enforcement, theme-isolated
search cache, bundle-8 end-to-end, disclosed counts, malformed-row gate,
no-retry 4xx, Node `>=22` with CI matrix 22.x/24.x. See README for details.

## [1.7.0] — 29 tools (published)

Inspo bridge, docs helpers, `aura_icon`, `aura_version`, `aura_prompt`.
