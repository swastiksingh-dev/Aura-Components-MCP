# Setup

Aura Components MCP is a stdio MCP server. It requires Node.js 22 or newer and has zero npm runtime dependencies. Ordinary catalogue and design-planning use does not require Chrome, ffmpeg, or REA; live upstream-backed tools need outbound network access.

**Version 2.5.0** is the current release, published on npm together with GitHub. The source checkout below also runs 2.5.0. Read the ethics and disclaimer in [README.md](README.md) before use.

## Run from source (2.5.0)

```sh
git clone https://github.com/swastiksingh-dev/Aura-Components-MCP.git
cd Aura-Components-MCP
npm install
npm run build
node ./dist/server.js
```

Startup text is written to stderr; the server waits for JSON-RPC on stdin/stdout.

## Install from npm

```sh
npx -y aura-components-mcp@2.5.0
```

Or install globally:

```sh
npm install --global aura-components-mcp@2.5.0
aura-components-mcp
```

## Client configuration

Client formats differ by product/version. These templates match this server's stdio shape; check current client docs for config locations and reload behavior. Use an absolute executable/server path if PATH resolution differs.

**Claude Code**

```sh
claude mcp add aura-components -- node /absolute/path/to/Aura-Components-MCP/dist/server.js
claude mcp list
```

For npm, use command `npx` with arguments `-y` and `aura-components-mcp@2.5.0`.

**Cursor / Windsurf**

```json
{
  "mcpServers": {
    "aura-components": {
      "command": "node",
      "args": ["/absolute/path/to/Aura-Components-MCP/dist/server.js"]
    }
  }
}
```

**Codex**

```sh
codex mcp add aura-components -- node /absolute/path/to/Aura-Components-MCP/dist/server.js
```

**OpenCode**

Use the shape in [`examples/opencode.json`](examples/opencode.json), changing the server path to the absolute local path.

**Other stdio clients**

Use command `node` with args `["/absolute/path/to/Aura-Components-MCP/dist/server.js"]`, or command `npx` with args `["-y", "aura-components-mcp@2.5.0"]`. No environment variables are required for ordinary use.

## Update reminders

`aura_status` and `aura_version` check the public npm registry for the latest published main release (cached; at most once per hour per process, on those calls) and return a reminder when a newer version exists. This is only a reminder: no usage data, prompts, files, or personal data are transferred; the check is a standard GET to the public npm version endpoint and compares npm's published main release, not branches or forks. When the reminder is active, the agent should tell the user to update for better output, link the GitHub repository for improvements, and invite them to star the repo if useful.

## Optional browser tools

Most tools need no browser. Chrome/Chromium enables screenshots, measured DOM structure/responsive checks and runtime motion inspection/recording (`AURA_CHROME_PATH` overrides discovery). ffmpeg (`AURA_FFMPEG_PATH`) is only needed for WebM encoding. Browser evidence is bounded and is not an accessibility or QA certification; responsive checks cover a capped set of widths and motion `record` is a scroll tour, not named interaction capture. Award indexing is explicit, bounded and never runs on startup; the local index defaults to `~/.aura-mcp/awards` (`AURA_AWARDS_DIR` overrides it).

## Troubleshooting

- **No tools appear:** check the absolute path or `npx` command/arguments and reload the client.
- **Server will not start:** verify `node --version` is 22+; from a clone run `npm run build` then `node ./dist/server.js`.
- **Live tools fail:** check outbound network and upstream availability. `npm run verify` tests the built server against live services and can fail when they are unavailable.
- **Browser operation says `BROWSER_UNAVAILABLE`:** install Chrome/Chromium or set `AURA_CHROME_PATH`; catalogue tools remain available.
- **WebM recording unavailable:** install ffmpeg or set `AURA_FFMPEG_PATH`.
- **Licensing:** free-only means free catalogue access, not an open-source or commercial reuse licence. Check Aura's terms and obtain permission before reuse.

See [README.md](README.md), [SECURITY.md](SECURITY.md), and [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
