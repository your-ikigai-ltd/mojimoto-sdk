# @mojimoto/cli

## 0.3.0

### Minor Changes

- 207fff6: `mojimoto migrate contentful` briefs your coding agent on moving a site's code from Contentful. After the space has been imported in the app, it finds every file that talks to Contentful, translates every content type, field, locale and pasted entry id with the import's map, writes that as a skill for Claude Code, a rule for Cursor and one file for everything else, and adds the Mojimoto connection to the site's env file.

### Patch Changes

- 7dc42ef: An unknown command now says to run `npx @mojimoto/cli@latest --help`, which works without the CLI installed and picks up the newest release. `mojimoto --version` prints the version that is installed, where it always said 0.1.0.
- e8155e9: `mojimoto init` points agents at Mojimoto's llms.txt from the skill, the Cursor rule and the CLAUDE.md/AGENTS.md note, for everything the skill doesn't cover.

## 0.2.0

### Minor Changes

- 22d5724: New `mojimoto init` command sets up Claude Code, Cursor and Codex for your project: a Mojimoto skill with your content model, a CLAUDE.md/AGENTS.md note, and the project's MCP server in `.mcp.json` and `.cursor/mcp.json`. Tokens stay in your environment, never in the repo.

### Patch Changes

- 7aa814b: Support for blocks fields. `@mojimoto/client` exports `MojimotoBlock` (`{ id, type, data }`) and `MojimotoSlice`. `<SliceZone>` renders blocks as well as referenced entries: pass `BlockComponents` to type the block components. Existing slice zones are unchanged. The agent skill written by `mojimoto init` now uses the MCP server's real tool names, points agents at the `mojimoto://content-model` resource, and recommends blocks for page sections.

## 0.1.1

### Patch Changes

- 5039210: Packages now declare their repository, which npm needs to verify publish provenance.
