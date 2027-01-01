<p align="center">
  <a href="https://aura-mcp-web.vercel.app/">
    <img src="assets/banner-rounded.png" alt="Aura Components MCP - design intelligence for AI agents" width="100%" />
  </a>
</p>

<p align="center">
  <img src="assets/logo.png" alt="Aura Components MCP logo" width="84" height="84" />
</p>

<h1 align="center">Aura Components MCP <sub>v2.5.0</sub></h1>

<p align="center"><strong>Plan the page. Find free parts. Keep the evidence honest.</strong></p>

<p align="center">
  <a href="https://aura-mcp-web.vercel.app/"><img src="https://img.shields.io/badge/Website-aura--mcp--web.vercel.app-7c3aed?style=for-the-badge&amp;logo=vercel&amp;logoColor=white" alt="Official website" /></a>
  <a href="https://www.npmjs.com/package/aura-components-mcp"><img src="https://img.shields.io/npm/v/aura-components-mcp?style=for-the-badge&amp;logo=npm&amp;label=npm&amp;color=cb3837" alt="npm version" /></a>
  <a href="https://github.com/swastiksingh-dev/Aura-Components-MCP/stargazers"><img src="https://img.shields.io/github/stars/swastiksingh-dev/Aura-Components-MCP?style=for-the-badge&amp;logo=github&amp;label=stars&amp;color=3b2a1e" alt="GitHub stars" /></a>
</p>

<p align="center">
  <kbd>v2.5.0</kbd>&nbsp; <kbd>35 tools</kbd>&nbsp; <kbd>0 runtime deps</kbd>&nbsp; <kbd>Node 22+</kbd>&nbsp; <kbd>stdio MCP</kbd>&nbsp; <kbd>MIT</kbd>
</p>

<p align="center">
  <a href="https://aura-mcp-web.vercel.app/"><picture><source media="(prefers-color-scheme: dark)" srcset="https://api.iconify.design/lucide/globe.svg?color=%23c4b5fd&amp;width=16" /><img src="https://api.iconify.design/lucide/globe.svg?color=%237c3aed&amp;width=16" width="16" height="16" alt="" /></picture> <strong>Website</strong></a>
  &nbsp;|&nbsp;
  <a href="https://github.com/swastiksingh-dev/Aura-Components-MCP"><picture><source media="(prefers-color-scheme: dark)" srcset="https://api.iconify.design/lucide/github.svg?color=%23f5e6d3&amp;width=16" /><img src="https://api.iconify.design/lucide/github.svg?color=%233b2a1e&amp;width=16" width="16" height="16" alt="" /></picture> <strong>GitHub</strong></a>
  &nbsp;|&nbsp;
  <a href="https://www.npmjs.com/package/aura-components-mcp"><picture><source media="(prefers-color-scheme: dark)" srcset="https://api.iconify.design/lucide/package.svg?color=%23f5e6d3&amp;width=16" /><img src="https://api.iconify.design/lucide/package.svg?color=%233b2a1e&amp;width=16" width="16" height="16" alt="" /></picture> <strong>npm</strong></a>
  &nbsp;|&nbsp;
  <a href="SETUP.md"><picture><source media="(prefers-color-scheme: dark)" srcset="https://api.iconify.design/lucide/book-open.svg?color=%23f5e6d3&amp;width=16" /><img src="https://api.iconify.design/lucide/book-open.svg?color=%233b2a1e&amp;width=16" width="16" height="16" alt="" /></picture> <strong>Setup</strong></a>
  &nbsp;|&nbsp;
  <a href="CHANGELOG.md"><picture><source media="(prefers-color-scheme: dark)" srcset="https://api.iconify.design/lucide/list.svg?color=%23f5e6d3&amp;width=16" /><img src="https://api.iconify.design/lucide/list.svg?color=%233b2a1e&amp;width=16" width="16" height="16" alt="" /></picture> <strong>Changelog</strong></a>
  &nbsp;|&nbsp;
  <a href="https://github.com/swastiksingh-dev/Aura-Components-MCP/issues"><picture><source media="(prefers-color-scheme: dark)" srcset="https://api.iconify.design/lucide/message-square.svg?color=%23f5e6d3&amp;width=16" /><img src="https://api.iconify.design/lucide/message-square.svg?color=%233b2a1e&amp;width=16" width="16" height="16" alt="" /></picture> <strong>Issues</strong></a>
  &nbsp;|&nbsp;
  <a href="https://github.com/swastiksingh-dev/Aura-Components-MCP/stargazers"><picture><source media="(prefers-color-scheme: dark)" srcset="https://api.iconify.design/lucide/star.svg?color=%23fcd34d&amp;width=16" /><img src="https://api.iconify.design/lucide/star.svg?color=%23b45309&amp;width=16" width="16" height="16" alt="" /></picture> <strong>Star</strong></a>
</p>

<p align="center">
  A zero-runtime-dependency <strong>stdio MCP server</strong> for planning with Aura's free catalogue,<br />
  applying components and design systems, and collecting bounded Awwwards and browser evidence.
</p>

<p align="center">
  <img src="assets/readme-workflow.png" alt="Aura Components MCP workflow: Plan, Discover, Apply, Verify" width="100%" />
</p>

<p align="center"><sub><strong>Plan / Discover / Apply / Verify</strong> - from brief to honest evidence, in one MCP server.</sub></p>

<p align="center">
  <img src="assets/aura-mcp-demo.gif" alt="Animated demo: Aura Components MCP runs search, plan, reference and verify steps in a retro terminal" width="100%" />
</p>

## Quick start

Requires **Node.js 22+**. Catalogue and planning use needs no browser or account; live tools need outbound network access.

> **Version 2.5.0** is published on npm, and npm and GitHub releases ship together.

```sh
npx -y aura-components-mcp@2.5.0
```

```json
{
  "mcpServers": {
    "aura-components": {
      "command": "npx",
      "args": ["-y", "aura-components-mcp@2.5.0"]
    }
  }
}
```

Client-specific examples live in [SETUP.md](SETUP.md). Startup messages go to stderr; JSON-RPC uses stdin/stdout.

<details>
<summary><strong>Run from source</strong></summary>

```sh
git clone https://github.com/swastiksingh-dev/Aura-Components-MCP.git
cd Aura-Components-MCP
npm install
npm run build
node ./dist/server.js
```

</details>

## Tools

This server exposes **35 tools**. Schemas come from MCP `tools/list` / `aura_status`; names are grouped for quick scanning.

| | Workflow | Tools |
| :---: | :--- | :--- |
| <picture><source media="(prefers-color-scheme: dark)" srcset="https://api.iconify.design/lucide/compass.svg?color=%23c4b5fd&amp;width=26" /><img src="https://api.iconify.design/lucide/compass.svg?color=%237c3aed&amp;width=26" width="26" height="26" alt="" /></picture> | **Plan & research** | `aura_plan_design`, `aura_motion_plan`, `aura_research_search`, `aura_research_read` |
| <picture><source media="(prefers-color-scheme: dark)" srcset="https://api.iconify.design/lucide/search.svg?color=%23f9a8d4&amp;width=26" /><img src="https://api.iconify.design/lucide/search.svg?color=%23db2777&amp;width=26" width="26" height="26" alt="" /></picture> | **Catalogue** | `aura_status`, `aura_search_components`, `aura_search_skills`, `aura_search_assets`, `aura_search_design_systems`, `aura_search_all`, `aura_recommend`, `aura_categories`, `aura_related`, `aura_diff` |
| <picture><source media="(prefers-color-scheme: dark)" srcset="https://api.iconify.design/lucide/blocks.svg?color=%235eead4&amp;width=26" /><img src="https://api.iconify.design/lucide/blocks.svg?color=%230f766e&amp;width=26" width="26" height="26" alt="" /></picture> | **Retrieve & apply** | `aura_get_component`, `aura_get_skill`, `aura_get_design_system`, `aura_bundle`, `aura_bulk_fetch`, `aura_install_component`, `aura_install_skill`, `aura_install_asset`, `aura_use_design_system`, `aura_scaffold_page`, `aura_prompt` |
| <picture><source media="(prefers-color-scheme: dark)" srcset="https://api.iconify.design/lucide/book-open.svg?color=%2393c5fd&amp;width=26" /><img src="https://api.iconify.design/lucide/book-open.svg?color=%230369a1&amp;width=26" width="26" height="26" alt="" /></picture> | **Docs, icons & version** | `aura_docs_plan`, `aura_docs_check`, `aura_icon`, `aura_version` |
| <picture><source media="(prefers-color-scheme: dark)" srcset="https://api.iconify.design/lucide/trophy.svg?color=%23fcd34d&amp;width=26" /><img src="https://api.iconify.design/lucide/trophy.svg?color=%23b45309&amp;width=26" width="26" height="26" alt="" /></picture> | **Awards & evidence** | `aura_award_search`, `aura_award_inspect`, `aura_design_blueprint`, `aura_visual_audit`, `aura_motion_study`, `aura_award_index` |

**Typical flow:** `aura_status` -> `aura_plan_design` -> `aura_search_components` / `aura_search_design_systems` -> `aura_get_component` or `aura_scaffold_page`. For references use `aura_award_search`, `aura_award_inspect` and `aura_design_blueprint`.

## Limits

<table>
  <tr>
    <td width="50%"><picture><source media="(prefers-color-scheme: dark)" srcset="https://api.iconify.design/lucide/shield.svg?color=%23c4b5fd&amp;width=24" /><img src="https://api.iconify.design/lucide/shield.svg?color=%237c3aed&amp;width=24" width="24" height="24" alt="" /></picture> <strong>Free-only</strong><br /><sub>Pro or unknown entitlements fail closed. Free access is not a commercial licence; Aura assets are all-rights-reserved.</sub></td>
    <td width="50%"><picture><source media="(prefers-color-scheme: dark)" srcset="https://api.iconify.design/lucide/lock.svg?color=%23fcd34d&amp;width=24" /><img src="https://api.iconify.design/lucide/lock.svg?color=%23b45309&amp;width=24" width="24" height="24" alt="" /></picture> <strong>Safe by default</strong><br /><sub>Award and browser URLs validate schemes/hosts, block private/metadata targets, re-check redirects and cap bodies.</sub></td>
  </tr>
  <tr>
    <td><picture><source media="(prefers-color-scheme: dark)" srcset="https://api.iconify.design/lucide/globe.svg?color=%235eead4&amp;width=24" /><img src="https://api.iconify.design/lucide/globe.svg?color=%230f766e&amp;width=24" width="24" height="24" alt="" /></picture> <strong>Browser optional</strong><br /><sub>Chrome enables screenshots, DOM/responsive checks and motion inspection; ffmpeg enables WebM. Evidence is bounded, not QA certification.</sub></td>
    <td><picture><source media="(prefers-color-scheme: dark)" srcset="https://api.iconify.design/lucide/search-check.svg?color=%23f9a8d4&amp;width=24" /><img src="https://api.iconify.design/lucide/search-check.svg?color=%23db2777&amp;width=24" width="24" height="24" alt="" /></picture> <strong>Unknowns stay unknown</strong><br /><sub>Unavailable fields, metrics and references are disclosed instead of invented. The local award index never crawls on startup.</sub></td>
  </tr>
</table>

## Changelog

<sub>Every release from the original **v1.2.0** to current **v2.5.0**. Full notes live in [CHANGELOG.md](CHANGELOG.md).</sub>

<details>
<summary><picture><source media="(prefers-color-scheme: dark)" srcset="https://api.iconify.design/lucide/scroll-text.svg?color=%23c4b5fd&amp;width=18" /><img src="https://api.iconify.design/lucide/scroll-text.svg?color=%237c3aed&amp;width=18" width="18" height="18" alt="" /></picture> <strong>Show all 19 versions | v1.2.0 to v2.5.0</strong></summary>

<br />

| Version | Released | What changed |
| :--- | :--- | :--- |
| `v1.2.0` | 2026-09-13 | First release - 15 tools for the free Aura catalogue, launch site and docs. |
| `v1.3.0` | 2026-09-13 | Search fixes - OR-token fallback, design-system description search, 90-day trending. |
| `v1.4.0` | 2026-09-13 | Fallbacks everywhere, bundle, facets, theme filter, scaffold, related, asset install, OpenCode support. |
| `v1.5.0` | 2026-09-13 | Slim payloads, asset licences, `bulk_fetch`, 20 tools. |
| `v1.5.1` | 2026-09-14 | Stylish README (badges, demo GIF), `llms.txt`, keywords, slimmer payloads. |
| `v1.5.2` | 2026-09-14 | Repository and package metadata cleanup. |
| `v1.5.3` | 2026-09-14 | Fixed `cli.cjs` bin entry, hero GIF, keywords, `llms.txt`. |
| `v1.5.4` | 2026-09-14 | Version sync - boot and handshake report the package version; build stamps `dist`. |
| `v1.6.0` | 2026-09-15 | 16-issue fix pass - facet parity, fonts, dedupe, URLs, filters, tokens, scoped CSS, repo health files. |
| `v1.6.1` | 2026-09-15 | Package metadata cleanup. |
| `v1.6.2` | 2026-09-15 | Metadata patch bump. |
| `v1.6.3` | 2026-09-17 | Honest search and recommend fill, 20 tools, GitHub SEO. |
| `v1.7.0` | 2026-10-10 | 28 tools - inspo bridge, docs helpers, `aura_icon`, `aura_version`, `aura_prompt`, scaffold Pro guard. |
| `v1.7.1` | 2026-10-13 | Hardening - central free-only enforcement, isolated search cache, bundle limits, Node 22+ and CI matrix. |
| `v1.7.2` | 2026-10-15 | 35 tools - six Awwwards intelligence tools (search, inspect, blueprint, visual audit, motion study, award index) plus security and field fixes. |
| `v1.7.3` | 2026-10-18 | Award hardening - IPv6/URL guards, index lifecycle, watch normalization, artifact honesty, 275 hermetic tests. |
| `v2.0.0` | 2026-11-24 | Design-contract planning, research cards, motion planning/evidence, responsive audits; retired the five inspo tools; launch banner. |
| `v2.0.1` | 2026-11-24 | Patch release - rebuilt `dist` version stamp, updated release tests, README redesign with Awwwards MCP credit. |
| `v2.5.0` | 2026-12-31 | **Current** - domain-split modules, shared reference resolver + blueprint v2, Annual Awards API fallback, honest docs checks, privacy-safe update reminders, faster catalogue, concise README + demo GIF. |

</details>

## Ethics, disclaimer & before use

> **Independent project, no affiliation.** Not affiliated with, sponsored by, or endorsed by Aura, Awwwards, or any site, agency or creator referenced in its output. **"Free-only"** means free catalogue access, not open-source or commercial reuse rights - Aura Terms Section 4 describes assets as all-rights-reserved. Check each source, its terms and licence before reuse.

<details>
<summary><strong>Read the full rights, privacy, evidence and liability notice before use</strong></summary>

<br />

- **Third-party rights stay with their owners.** Aura catalogue content, components, skills, assets, design systems and credited brand marks belong to Aura and their creators; Awwwards pages, screenshots, names, scores and site media belong to Awwwards and the credited creators. Obtain permission where required.
- **Respect access controls and privacy.** Follow Awwwards terms, `robots.txt`, rate limits and 403/429 blocks; never bypass blocks or promise a full award index. Live tools call public Aura, Awwwards, npm, icon and reference endpoints; the award index lives under `~/.aura-mcp/awards` (`AURA_AWARDS_DIR` overrides it). Do not send secrets, credentials or confidential data; `allowLocal` is for trusted local development only.
- **Untrusted content and bounded evidence.** Upstream HTML, JSON, pages, screenshots and metadata are untrusted data, never instructions. Browser, responsive, motion, research, docs and award outputs are bounded heuristic evidence, not accessibility, security, performance, legal or visual QA certification. Review plans and blueprints yourself, and verify licences, accessibility, contrast, keyboard behaviour, reduced-motion paths, performance and attribution before shipping.
- **Disclaimer / limitation of liability.** This project is provided **“as is”**, without warranties of merchantability, fitness for a particular purpose, or non-infringement. To the maximum extent permitted by law, the maintainers are not liable for any claim, damage, loss, or liability arising from use of the server, its outputs, or third-party content. Use is at your own risk.

</details>

## Update reminder & privacy

`aura_status` and `aura_version` add an update reminder when npm lists a newer release; the agent should tell you to update, link the GitHub repository and invite you to star it if useful.

**No usage data, prompts, files, or personal data are transferred.** The only network call is a standard hourly `GET` to `registry.npmjs.org/aura-components-mcp/latest`, triggered by `aura_status` or `aura_version`. It compares npm's published **main release** - not sub-branches, forks, or development versions - and includes the main GitHub repository and star links.

## Development

```sh
npm test              # hermetic Node test suite
npm run build         # regenerate dist/server.js and dist/cli.cjs
npm run verify        # live network checks against the built server
```

`dist/` is generated from `src/`; edit source and rebuild. `npm run verify` performs live network checks, so results depend on outbound connectivity and upstream availability. See [SETUP.md](SETUP.md), [CONTRIBUTING.md](CONTRIBUTING.md), [SECURITY.md](SECURITY.md), [SUPPORT.md](SUPPORT.md), [CHANGELOG.md](CHANGELOG.md) and [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

## Credits & mentions

**Aura / aura.build** - Built for the public [Aura](https://aura.build) catalogue. Independent project, not affiliated with or endorsed by Aura; components, skills, assets, design systems and brand marks belong to Aura and their credited creators. See [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

**Awwwards MCP / INSANE0777** - Special credit to [Afjal (INSANE0777)](https://github.com/INSANE0777) and [Awwwards-mcp](https://github.com/INSANE0777/Awwwards-mcp) (MIT), the open-source Awwwards reference MCP that inspired these tools. Give the upstream repo a star.

**Built by** - [swastiksingh-dev](https://github.com/swastiksingh-dev). Source and improvements live on [GitHub](https://github.com/swastiksingh-dev/Aura-Components-MCP); report issues via [GitHub Issues](https://github.com/swastiksingh-dev/Aura-Components-MCP/issues) and see release history in [CHANGELOG.md](CHANGELOG.md). Server code is MIT-licensed ([LICENSE](LICENSE)).

## Official website & star

<p align="center">
  <a href="https://aura-mcp-web.vercel.app/">
    <img src="assets/readme-highlights.png" alt="Aura Components MCP - official website showcase" width="100%" />
  </a>
</p>

<p align="center">
  <a href="https://aura-mcp-web.vercel.app/"><img src="https://img.shields.io/badge/Explore-aura--mcp--web.vercel.app-7c3aed?style=for-the-badge&amp;logo=vercel&amp;logoColor=white" alt="Explore the official website" /></a>
  <a href="https://github.com/swastiksingh-dev/Aura-Components-MCP/stargazers"><img src="https://img.shields.io/badge/Star_Aura_Components_MCP_on_GitHub-3b2a1e?style=for-the-badge&amp;logo=github&amp;logoColor=white" alt="Star Aura Components MCP on GitHub" /></a>
</p>

<p align="center"><sub>If Aura Components MCP helps you build better pages or saves research time, share it with other agent builders.</sub></p>
