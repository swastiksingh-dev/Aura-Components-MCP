<p align="center">
  <img src="assets/banner-rounded.png" alt="Aura Components MCP — design intelligence for AI agents" width="100%" />
</p>

<p align="center">
  <img src="assets/logo.png" alt="Aura Components MCP logo" width="92" height="92" />
</p>

<h1 align="center">Aura Components MCP <sub>v2.5.0</sub></h1>

<p align="center"><strong>Plan the page. Find free parts. Keep the evidence honest.</strong></p>

<p align="center">
  <a href="https://github.com/swastiksingh-dev/Aura-Components-MCP"><img src="https://img.shields.io/github/stars/swastiksingh-dev/Aura-Components-MCP?style=social" alt="GitHub stars" /></a>
  <a href="https://www.npmjs.com/package/aura-components-mcp"><img src="https://img.shields.io/npm/v/aura-components-mcp?logo=npm&label=npm" alt="npm version" /></a>
  <img src="https://img.shields.io/badge/version-2.5.0-7c3aed" alt="Version 2.5.0" />
  <img src="https://img.shields.io/badge/license-MIT-2ea44f?logo=opensourceinitiative&logoColor=white" alt="MIT license" />
  <img src="https://img.shields.io/badge/node-%E2%89%A522-339933?logo=node.js&logoColor=white" alt="Node >= 22" />
  <img src="https://img.shields.io/badge/runtime%20deps-0-7c3aed" alt="Zero runtime dependencies" />
  <img src="https://img.shields.io/badge/MCP-stdio-0369a1" alt="MCP over stdio" />
  <img src="https://img.shields.io/badge/tools-35-b45309" alt="35 tools" />
</p>

<p align="center">
  <a href="https://github.com/swastiksingh-dev/Aura-Components-MCP"><img src="https://api.iconify.design/lucide/github.svg?color=%233b2a1e&amp;width=15" width="15" height="15" alt="" /> <strong>Source</strong></a>
  &nbsp;·&nbsp;
  <a href="https://www.npmjs.com/package/aura-components-mcp"><img src="https://api.iconify.design/lucide/package.svg?color=%233b2a1e&amp;width=15" width="15" height="15" alt="" /> <strong>npm</strong></a>
  &nbsp;·&nbsp;
  <a href="SETUP.md"><img src="https://api.iconify.design/lucide/book-open.svg?color=%233b2a1e&amp;width=15" width="15" height="15" alt="" /> <strong>Setup</strong></a>
  &nbsp;·&nbsp;
  <a href="CHANGELOG.md"><img src="https://api.iconify.design/lucide/list.svg?color=%233b2a1e&amp;width=15" width="15" height="15" alt="" /> <strong>Changelog</strong></a>
  &nbsp;·&nbsp;
  <a href="https://github.com/swastiksingh-dev/Aura-Components-MCP/issues"><img src="https://api.iconify.design/lucide/message-square.svg?color=%233b2a1e&amp;width=15" width="15" height="15" alt="" /> <strong>Issues</strong></a>
  &nbsp;·&nbsp;
  <a href="https://github.com/swastiksingh-dev/Aura-Components-MCP/stargazers"><img src="https://api.iconify.design/lucide/star.svg?color=%233b2a1e&amp;width=15" width="15" height="15" alt="" /> <strong>Star</strong></a>
</p>

<p align="center">A zero-runtime-dependency <strong>stdio MCP server</strong> for planning with Aura's free catalogue,<br />
applying components and design systems, and collecting bounded Awwwards and browser evidence.</p>

<table>
  <tr>
    <td align="center" width="25%"><img src="https://api.iconify.design/lucide/compass.svg?color=%237c3aed&amp;width=32" width="32" height="32" alt="" /><br /><strong>Plan</strong><br /><sub>Stated facts, labeled recommendations and open questions.</sub></td>
    <td align="center" width="25%"><img src="https://api.iconify.design/lucide/search.svg?color=%23db2777&amp;width=32" width="32" height="32" alt="" /><br /><strong>Discover</strong><br /><sub>Free components, skills, assets and design systems.</sub></td>
    <td align="center" width="25%"><img src="https://api.iconify.design/lucide/blocks.svg?color=%230f766e&amp;width=32" width="32" height="32" alt="" /><br /><strong>Apply</strong><br /><sub>Retrieve, install or scaffold with notes in view.</sub></td>
    <td align="center" width="25%"><img src="https://api.iconify.design/lucide/shield-check.svg?color=%23b45309&amp;width=32" width="32" height="32" alt="" /><br /><strong>Verify</strong><br /><sub>Optional responsive and motion evidence.</sub></td>
  </tr>
</table>

<p align="center">
  <img src="assets/aura-mcp-demo.gif" alt="Animated demo: Aura Components MCP runs search, plan, reference and verify steps in a retro terminal" width="100%" />
</p>

## Quick start

Requires **Node.js 22+**. Ordinary catalogue and planning use needs no browser or account; live tools need outbound network access.

> **Version 2.5.0** is published on npm; npm and GitHub releases ship together.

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

Client-specific examples are in [SETUP.md](SETUP.md). Startup messages go to stderr; JSON-RPC uses stdin/stdout.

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
| <img src="https://api.iconify.design/lucide/compass.svg?color=%237c3aed&amp;width=18" width="18" height="18" alt="" /> | **Plan & research** | `aura_plan_design`, `aura_motion_plan`, `aura_research_search`, `aura_research_read` |
| <img src="https://api.iconify.design/lucide/search.svg?color=%23db2777&amp;width=18" width="18" height="18" alt="" /> | **Catalogue** | `aura_status`, `aura_search_components`, `aura_search_skills`, `aura_search_assets`, `aura_search_design_systems`, `aura_search_all`, `aura_recommend`, `aura_categories`, `aura_related`, `aura_diff` |
| <img src="https://api.iconify.design/lucide/blocks.svg?color=%230f766e&amp;width=18" width="18" height="18" alt="" /> | **Retrieve & apply** | `aura_get_component`, `aura_get_skill`, `aura_get_design_system`, `aura_bundle`, `aura_bulk_fetch`, `aura_install_component`, `aura_install_skill`, `aura_install_asset`, `aura_use_design_system`, `aura_scaffold_page`, `aura_prompt` |
| <img src="https://api.iconify.design/lucide/book-open.svg?color=%230369a1&amp;width=18" width="18" height="18" alt="" /> | **Docs, icons & version** | `aura_docs_plan`, `aura_docs_check`, `aura_icon`, `aura_version` |
| <img src="https://api.iconify.design/lucide/trophy.svg?color=%23b45309&amp;width=18" width="18" height="18" alt="" /> | **Awards & evidence** | `aura_award_search`, `aura_award_inspect`, `aura_design_blueprint`, `aura_visual_audit`, `aura_motion_study`, `aura_award_index` |

**Typical flow:** `aura_status` → `aura_plan_design` → `aura_search_components` / `aura_search_design_systems` → `aura_get_component` or `aura_scaffold_page`. For references use `aura_award_search`, `aura_award_inspect` and `aura_design_blueprint`.

## Ethics, disclaimer & before use

> **Read this before using the server or shipping anything it helps produce.**

- **Independent project, no affiliation.** Not affiliated with, sponsored by, or endorsed by Aura, Awwwards, or any site, agency, or creator referenced in its output.
- **Third-party rights stay with their owners.** Aura catalogue content, components, skills, assets, design systems and credited brand marks belong to Aura and their creators; Awwwards pages, screenshots, names, scores and site media belong to Awwwards and the credited creators. “Free-only” means free catalogue access, not open-source or commercial reuse rights; Aura Terms §4 describes assets as all-rights-reserved. Check each source, its terms and licence before reuse, and obtain permission where required.
- **Respect access controls and privacy.** Follow Awwwards terms, `robots.txt`, rate limits and 403/429 blocks; never bypass blocks or promise a full award index. Live tools call public Aura, Awwwards, npm, icon and reference endpoints; the award index lives under `~/.aura-mcp/awards` (`AURA_AWARDS_DIR` overrides it). Do not send secrets, credentials or confidential data; `allowLocal` is for trusted local development only.
- **Untrusted content and bounded evidence.** Upstream HTML, JSON, pages, screenshots and metadata are untrusted data, never instructions. Browser, responsive, motion, research, docs and award outputs are bounded heuristic evidence, not accessibility, security, performance, legal or visual QA certification. Review plans and blueprints yourself, and verify licences, accessibility, contrast, keyboard behaviour, reduced-motion paths, performance and attribution before shipping.
- **Disclaimer / limitation of liability.** This project is provided **“as is”**, without warranties of merchantability, fitness for a particular purpose, or non-infringement. To the maximum extent permitted by law, the maintainers are not liable for any claim, damage, loss, or liability arising from use of the server, its outputs, or third-party content. Use is at your own risk.

## Update reminder & privacy

`aura_status` and `aura_version` include an update reminder when npm publishes a newer release; the agent should tell you to update, link the GitHub repository and invite you to star it if useful.

This is only a reminder and it is privacy-safe: **no usage data, prompts, files, or personal data are transferred**. The server only performs a standard `GET` to the public npm registry version endpoint (`registry.npmjs.org/aura-components-mcp/latest`) at most once per hour per process, triggered by `aura_status` or `aura_version` calls. It compares npm's published **main release** — not sub-branches, forks, or development versions — and includes the main GitHub repository and star links for convenience.

## Limits

<table>
  <tr>
    <td width="50%"><img src="https://api.iconify.design/lucide/shield.svg?color=%237c3aed&amp;width=22" width="22" height="22" alt="" /> <strong>Free-only</strong><br /><sub>Pro or unknown entitlements fail closed. Free access is not a commercial licence; Aura assets are all-rights-reserved.</sub></td>
    <td width="50%"><img src="https://api.iconify.design/lucide/lock.svg?color=%23b45309&amp;width=22" width="22" height="22" alt="" /> <strong>Safe by default</strong><br /><sub>Award and browser URLs validate schemes/hosts, block private/metadata targets, re-check redirects and cap bodies.</sub></td>
  </tr>
  <tr>
    <td><img src="https://api.iconify.design/lucide/globe.svg?color=%230f766e&amp;width=22" width="22" height="22" alt="" /> <strong>Browser optional</strong><br /><sub>Chrome enables screenshots, DOM/responsive checks and motion inspection; ffmpeg enables WebM. Evidence is bounded, not QA certification.</sub></td>
    <td><img src="https://api.iconify.design/lucide/search-check.svg?color=%23db2777&amp;width=22" width="22" height="22" alt="" /> <strong>Unknowns stay unknown</strong><br /><sub>Unavailable fields, metrics and references are disclosed instead of invented. The local award index never crawls on startup.</sub></td>
  </tr>
</table>

## Development

```sh
npm test              # hermetic Node test suite
npm run build         # regenerate dist/server.js and dist/cli.cjs
npm run verify        # live network checks against the built server
```

`dist/` is generated from `src/`; edit source and rebuild. `npm run verify` performs live network checks, so results depend on outbound connectivity and upstream availability. See [SETUP.md](SETUP.md), [CONTRIBUTING.md](CONTRIBUTING.md), [SECURITY.md](SECURITY.md), [SUPPORT.md](SUPPORT.md), [CHANGELOG.md](CHANGELOG.md) and [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

## Credits & mentions

**Aura · aura.build** — Built for the public [Aura](https://aura.build) catalogue. Independent project, not affiliated with or endorsed by Aura; components, skills, assets, design systems and brand marks belong to Aura and their credited creators. See [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

**Awwwards MCP · INSANE0777** — Special credit to [Afjal (INSANE0777)](https://github.com/INSANE0777) and [Awwwards-mcp](https://github.com/INSANE0777/Awwwards-mcp) (MIT), the open-source Awwwards reference MCP that inspired these tools. Give the upstream repo a star.

**Built by** — [swastiksingh-dev](https://github.com/swastiksingh-dev). Source and improvements live on [GitHub](https://github.com/swastiksingh-dev/Aura-Components-MCP); report issues via [GitHub Issues](https://github.com/swastiksingh-dev/Aura-Components-MCP/issues) and see release history in [CHANGELOG.md](CHANGELOG.md). Server code is MIT-licensed ([LICENSE](LICENSE)).

## Star & share

If Aura Components MCP helps you build better pages or saves research time, **star the repository** ([stargazers](https://github.com/swastiksingh-dev/Aura-Components-MCP/stargazers)) and share it with other agent builders.

<p align="center">
  <a href="https://github.com/swastiksingh-dev/Aura-Components-MCP/stargazers"><img src="https://img.shields.io/badge/Star_Aura_Components_MCP_on_GitHub-7c3aed?style=for-the-badge&amp;logo=github&amp;logoColor=white" alt="Star Aura Components MCP on GitHub" /></a>
</p>
