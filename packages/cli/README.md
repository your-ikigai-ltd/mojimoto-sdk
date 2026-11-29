# @mojimoto/cli

Command-line tool for the **Mojimoto** headless CMS. Today it does one thing: download the
generated TypeScript types for your project's content model, so your editor gets full
autocomplete against the delivery API.

You don't need to install it — run it on demand with `npx`:

```bash
npx @mojimoto/cli types \
  --endpoint https://mojimoto.com/api/v1 \
  --project decentenergy \
  --token "$MOJIMOTO_TOKEN"
```

This writes `mojimoto.generated.ts` into the current directory.

## Set up your coding agent

```bash
npx @mojimoto/cli init --project my-site --token mjmt_your_read_token
```

Writes everything Claude Code, Cursor and Codex need to work with your project:

| File | For |
| --- | --- |
| `.claude/skills/mojimoto/SKILL.md` | Claude Code: how to read, write and model content in Mojimoto |
| `.claude/skills/mojimoto/reference/content-model.md` | Your project's content model, downloaded with the read token |
| `CLAUDE.md`, `AGENTS.md` | A short note pointing the agent at the skill (added between markers, so re-running replaces it) |
| `.mcp.json`, `.cursor/mcp.json` | The project's MCP server, added alongside any servers you already have |
| `.cursor/rules/mojimoto.mdc` | Cursor rule with the same guidance |

Pick agents with `--agent claude,cursor` (default: all). The MCP configs read `MOJIMOTO_WRITE_TOKEN` from your environment, so no token is written to your repo. Re-running keeps your edits to the skill unless you pass `--force`.

## Move a site from Contentful

First import the space in the app: open your project, go to **Get started** and choose **Import from Contentful**. Then, in your site's repository:

```bash
npx @mojimoto/cli migrate contentful --project my-site --token mjmt_your_read_token
```

It finds every place your code talks to Contentful and writes your coding agent a brief for moving it across:

| File | For |
| --- | --- |
| `.claude/skills/mojimoto-from-contentful/SKILL.md` | Claude Code: how to move a site's code from Contentful to Mojimoto |
| `.claude/skills/mojimoto-from-contentful/reference/contentful-map.md` | What every content type, field and locale is called now, the files that talk to Contentful, and any Contentful ids pasted into the code |
| `.cursor/rules/mojimoto-from-contentful.mdc` | Cursor: the same guidance and map, as one rule |
| `CONTENTFUL-MIGRATION.md` | Codex and people: the same again, as one file |
| `.env.local` | `MOJIMOTO_ENDPOINT`, `MOJIMOTO_PROJECT` and `MOJIMOTO_TOKEN`, added beside what is there |

Then tell your agent to follow it. Nothing in your code is changed by the command itself, and no Contentful secret is read out of your env files, only the names of the variables. Run it again after importing again to refresh the map.

## Configuration

Each option can be passed as a flag or an environment variable:

| Flag | Env var | Description |
| --- | --- | --- |
| `--endpoint <url>` | `MOJIMOTO_ENDPOINT` | Delivery endpoint. |
| `--project <slug>` | `MOJIMOTO_PROJECT` | Project slug. |
| `--token <token>` | `MOJIMOTO_TOKEN` | A **read** API token. |
| `-o, --output <file>` | — | Output path (default `mojimoto.generated.ts`). |

With the env vars set, the command is just:

```bash
mojimoto types -o types/mojimoto.ts
```

## Use it in your build

Add a script so types regenerate on demand (and optionally before builds):

```jsonc
// package.json
{
  "scripts": {
    "cms:types": "mojimoto types -o types/mojimoto.ts",
    "prebuild": "mojimoto types -o types/mojimoto.ts"
  }
}
```

Then consume the output with the client:

```ts
import { createClient, type MojimotoDocument } from '@mojimoto/client';
import type { MarketingPageData } from './types/mojimoto';

const home = await cms.byUid<MojimotoDocument<'marketing_page', MarketingPageData>>(
  'marketing_page',
  'home',
);
home?.data.headline; // ✅ typed
```

> Commit the generated file, or regenerate it in CI — whichever your team prefers. It only
> changes when your content model changes.

## How it works

The CLI calls `GET {endpoint}/{project}/types` with your read token; the Mojimoto delivery API
returns the TypeScript declarations for that project. No access to the CMS source code is
required — everything comes through the hosted API.

## License

MIT © Your Ikigai Ltd
