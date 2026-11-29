---
'@mojimoto/cli': minor
---

`mojimoto migrate contentful` briefs your coding agent on moving a site's code from Contentful. After the space has been imported in the app, it finds every file that talks to Contentful, translates every content type, field, locale and pasted entry id with the import's map, writes that as a skill for Claude Code, a rule for Cursor and one file for everything else, and adds the Mojimoto connection to the site's env file.
