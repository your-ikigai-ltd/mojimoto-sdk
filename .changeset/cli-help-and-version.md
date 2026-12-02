---
'@mojimoto/cli': patch
---

An unknown command now says to run `npx @mojimoto/cli@latest --help`, which works without the CLI installed and picks up the newest release. `mojimoto --version` prints the version that is installed, where it always said 0.1.0.
