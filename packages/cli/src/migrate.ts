import { relative, resolve } from 'node:path';
import { type Agent, parseAgents } from './init';

export interface MigrateValues {
  endpoint?: string;
  project?: string;
  token?: string;
  agent?: string;
  force?: boolean;
}

export interface MigrateIO {
  fetch: typeof fetch;
  write: (path: string, contents: string) => Promise<void>;
  read: (path: string) => Promise<string | null>;
  list: (directory: string) => Promise<string[]>;
  out: (message: string) => void;
  err: (message: string) => void;
  env: NodeJS.ProcessEnv;
  cwd: string;
}

interface MappedField {
  contentful: string;
  mojimoto: string;
  was: string;
  type: string;
  localized: boolean;
}

interface MappedContentType {
  contentful: string;
  mojimoto: string;
  name: string;
  format: string;
  fields: MappedField[];
}

export interface ContentfulMap {
  space: string;
  space_name: string | null;
  imported_at: string | null;
  locales: { contentful: string; mojimoto: string | null; default: boolean }[];
  content_types: MappedContentType[];
  entries?: Record<string, { id: number; type: string; uid: string | null }>;
  assets?: Record<string, { id: number | null; url: string | null }>;
}

interface FileFinding {
  file: string;
  uses: string[];
}

interface IdFinding {
  file: string;
  contentful: string;
  now: string;
}

export interface Findings {
  files: FileFinding[];
  ids: IdFinding[];
  packages: string[];
}

const SOURCE_FILE = /\.(c|m)?(j|t)sx?$|\.(vue|svelte|astro|graphql|gql)$/;
const ENV_FILE = /(^|\/)\.env(\.[\w.-]+)?$/;
const CONFIG_FILE = /(^|\/)(package\.json|netlify\.toml|vercel\.json|gatsby-config\.(j|t)s)$/;

const CONTENTFUL_PACKAGES = [
  'contentful',
  'contentful-management',
  '@contentful/rich-text-react-renderer',
  '@contentful/rich-text-html-renderer',
  '@contentful/rich-text-plain-text-renderer',
  '@contentful/rich-text-types',
  '@contentful/live-preview',
  'gatsby-source-contentful',
];

/** What a file does with Contentful, from its text alone. Values of secrets are never read out. */
export function usesIn(file: string, contents: string): string[] {
  const uses: string[] = [];

  if (ENV_FILE.test(file)) {
    const names = [...new Set(contents.match(/\bCONTENTFUL_[A-Z0-9_]+/g) ?? [])];

    return names.length > 0 ? [`sets ${names.join(', ')}`] : [];
  }

  for (const name of CONTENTFUL_PACKAGES) {
    const escaped = name.replace(/[/-]/g, '\\$&');
    const isImported = new RegExp(`(from|require\\(|import\\()\\s*['"\`]${escaped}['"\`]`).test(contents);
    const isDependency = file.endsWith('package.json') && new RegExp(`"${escaped}"\\s*:`).test(contents);

    if (isImported) {
      uses.push(`imports \`${name}\``);
    }

    if (isDependency) {
      uses.push(`depends on \`${name}\``);
    }
  }

  if (/graphql\.contentful\.com/.test(contents)) {
    uses.push('calls the GraphQL API');
  }

  if (/(cdn|preview)\.contentful\.com/.test(contents)) {
    uses.push('calls the REST API by its address');
  }

  if (/ctfassets\.net/.test(contents)) {
    uses.push("names Contentful's file host");
  }

  const variables = [...new Set(contents.match(/\bCONTENTFUL_[A-Z0-9_]+/g) ?? [])];

  if (variables.length > 0) {
    uses.push(`reads ${variables.join(', ')}`);
  }

  const readsShapes = SOURCE_FILE.test(file) && /\.fields\.|\.sys\.|\bfields\??\[/.test(contents);

  if (readsShapes) {
    uses.push("reads Contentful's entry shape (`.fields`, `.sys`)");
  }

  return uses;
}

/** Entry and file ids that Contentful generated and someone pasted into the code. */
export function idsIn(file: string, contents: string, map: ContentfulMap): IdFinding[] {
  const found: IdFinding[] = [];
  const seen = new Set<string>();

  for (const [, id] of contents.matchAll(/['"`]([A-Za-z0-9_-]{16,64})['"`]/g)) {
    if (!id || seen.has(id)) {
      continue;
    }

    const entry = map.entries?.[id];
    const asset = map.assets?.[id];

    if (!entry && !asset) {
      continue;
    }

    seen.add(id);

    const now = entry
      ? entry.uid
        ? `entry ${entry.id}: \`cms.byUid('${entry.type}', '${entry.uid}')\``
        : `entry ${entry.id}: \`cms.first({ type: '${entry.type}' })\` or \`cms.byId(${entry.id})\``
      : asset!.id === null
        ? `file not copied, still at ${asset!.url}`
        : `file ${asset!.id}: ${asset!.url}`;

    found.push({ file, contentful: id, now });
  }

  return found;
}

/** The Mojimoto packages a site needs, from what it already depends on. */
export function packagesFor(packageJson: string | null): string[] {
  let dependencies: Record<string, string> = {};

  try {
    const parsed = JSON.parse(packageJson ?? '{}');

    dependencies = { ...parsed.dependencies, ...parsed.devDependencies };
  } catch {
    dependencies = {};
  }

  if ('next' in dependencies) {
    return ['@mojimoto/client', '@mojimoto/next', '@mojimoto/react'];
  }

  if ('nuxt' in dependencies) {
    return ['@mojimoto/nuxt'];
  }

  if ('react' in dependencies) {
    return ['@mojimoto/client', '@mojimoto/react'];
  }

  if ('vue' in dependencies) {
    return ['@mojimoto/client', '@mojimoto/vue'];
  }

  return ['@mojimoto/client'];
}

async function installCommand(packages: string[], io: MigrateIO): Promise<string> {
  const has = async (file: string) => (await io.read(resolve(io.cwd, file))) !== null;

  if (await has('pnpm-lock.yaml')) {
    return `pnpm add ${packages.join(' ')}`;
  }

  if (await has('yarn.lock')) {
    return `yarn add ${packages.join(' ')}`;
  }

  if ((await has('bun.lockb')) || (await has('bun.lock'))) {
    return `bun add ${packages.join(' ')}`;
  }

  return `npm install ${packages.join(' ')}`;
}

function table(headings: string[], rows: string[][]): string {
  const line = (cells: string[]) => `| ${cells.join(' | ')} |`;

  return [line(headings), line(headings.map(() => '---')), ...rows.map(line)].join('\n');
}

/** The map and what was found in this repository, as the brief an agent or a person works from. */
export function briefMarkdown(map: ContentfulMap, findings: Findings, project: string): string {
  const spaceName = map.space_name ?? map.space;
  const leftBehind = Object.entries(map.assets ?? {}).filter(([, asset]) => asset.id === null);

  const sections: string[] = [
    `# Contentful to Mojimoto: where everything went`,
    `The Contentful space "${spaceName}" (\`${map.space}\`) was imported into the Mojimoto project \`${project}\`${map.imported_at ? ` on ${map.imported_at.slice(0, 10)}` : ''}. Use these ids. Never guess one.`,
    `## Locales`,
    table(
      ['Contentful', 'Mojimoto', ''],
      map.locales.map((locale) => [
        `\`${locale.contentful}\``,
        locale.mojimoto ? `\`${locale.mojimoto}\`` : 'not imported',
        locale.default ? 'default' : '',
      ]),
    ),
    `## Content types`,
    table(
      ['Contentful', 'Mojimoto', 'Name', 'Format'],
      map.content_types.map((type) => [`\`${type.contentful}\``, `\`${type.mojimoto}\``, type.name, type.format]),
    ),
    `A \`page\` is a collection: fetch an entry with \`cms.byUid(type, uid)\`. A \`single\` has one entry: \`cms.first({ type })\`. A \`component\` is reached through the entry that links to it.`,
    `## Fields`,
  ];

  for (const type of map.content_types) {
    sections.push(
      `### \`${type.contentful}\` is now \`${type.mojimoto}\``,
      table(
        ['Contentful', 'Mojimoto', 'Was', 'Now', ''],
        type.fields.map((field) => [
          `\`fields.${field.contentful}\``,
          `\`data.${field.mojimoto}\``,
          field.was,
          `\`${field.type}\``,
          field.localized ? 'translated' : '',
        ]),
      ),
    );
  }

  sections.push(`## Where this repository talks to Contentful`);

  sections.push(
    findings.files.length > 0
      ? table(
          ['File', 'What it does'],
          findings.files.map((finding) => [`\`${finding.file}\``, finding.uses.join('; ')]),
        )
      : 'Nothing was found. Check that this is the right repository.',
  );

  if (findings.ids.length > 0) {
    sections.push(
      `## Contentful ids written into the code`,
      table(
        ['File', 'Contentful id', 'Now'],
        findings.ids.map((finding) => [`\`${finding.file}\``, `\`${finding.contentful}\``, finding.now]),
      ),
    );
  }

  if (leftBehind.length > 0) {
    sections.push(
      `## Files still on Contentful`,
      `${leftBehind.length} file(s) could not be copied and still load from Contentful. They stop working when the space is closed, so tell the user.`,
      leftBehind
        .slice(0, 25)
        .map(([id, asset]) => `- \`${id}\`: ${asset.url}`)
        .join('\n'),
    );
  }

  sections.push(`## Packages`, `Install: \`${findings.packages.join(' ')}\`. Remove Contentful's only once the site works without them.`);

  return `${sections.join('\n\n')}\n`;
}

function fallbackSkill(siteRoot: string): string {
  return `---
name: mojimoto-from-contentful
description: Move this site's code from Contentful to Mojimoto. Use when asked to migrate, switch or move the site from Contentful.
---

# Moving this site's code from Contentful to Mojimoto

Read ${siteRoot}/.well-known/agent-skills/mojimoto-from-contentful/SKILL.md and follow it. It could not be downloaded when this file was written.

The ids to use are in \`reference/contentful-map.md\` beside this file.
`;
}

async function downloadSkill(siteRoot: string, io: MigrateIO): Promise<string> {
  try {
    const response = await io.fetch(`${siteRoot}/.well-known/agent-skills/mojimoto-from-contentful/SKILL.md`);

    return response.ok ? await response.text() : fallbackSkill(siteRoot);
  } catch {
    return fallbackSkill(siteRoot);
  }
}

function withoutFrontMatter(markdown: string): string {
  return markdown.replace(/^---\n[\s\S]*?\n---\n+/, '');
}

/** Add the connection to the site's env file, leaving anything already set alone. */
async function addConnection(endpoint: string, project: string, token: string, io: MigrateIO): Promise<void> {
  const candidates = ['.env.local', '.env'];
  let file = '.env.local';
  let existing = '';

  for (const candidate of candidates) {
    const contents = await io.read(resolve(io.cwd, candidate));

    if (contents !== null) {
      file = candidate;
      existing = contents;
      break;
    }
  }

  const wanted: [string, string][] = [
    ['MOJIMOTO_ENDPOINT', endpoint],
    ['MOJIMOTO_PROJECT', project],
    ['MOJIMOTO_TOKEN', token],
  ];

  const missing = wanted.filter(([name]) => !new RegExp(`^${name}=`, 'm').test(existing));

  if (missing.length === 0) {
    io.out(`• ${file} already has the Mojimoto connection.`);

    return;
  }

  const separator = existing === '' || existing.endsWith('\n') ? '' : '\n';
  const lines = missing.map(([name, value]) => `${name}=${value}`).join('\n');

  await io.write(resolve(io.cwd, file), `${existing}${separator}${lines}\n`);

  io.out(`✓ Added ${missing.map(([name]) => name).join(', ')} to ${file}`);
}

export async function scan(map: ContentfulMap, io: MigrateIO): Promise<Findings> {
  const files = await io.list(io.cwd);
  const findings: Findings = { files: [], ids: [], packages: [] };

  for (const absolute of files.sort()) {
    const file = relative(io.cwd, absolute);
    const isWorthReading = SOURCE_FILE.test(file) || ENV_FILE.test(file) || CONFIG_FILE.test(file);

    if (!isWorthReading) {
      continue;
    }

    const contents = await io.read(absolute);

    if (contents === null || contents.length > 500_000) {
      continue;
    }

    const uses = usesIn(file, contents);
    const talksToContentful = uses.some((use) => !use.startsWith("reads Contentful's entry shape"));

    // A `.fields.` on its own is not proof. It is only worth listing beside a real sign.
    if (talksToContentful || (uses.length > 0 && /contentful/i.test(contents))) {
      findings.files.push({ file, uses });
    }

    if (SOURCE_FILE.test(file)) {
      findings.ids.push(...idsIn(file, contents, map));
    }
  }

  findings.packages = packagesFor(await io.read(resolve(io.cwd, 'package.json')));

  return findings;
}

export async function migrate(positionals: string[], values: MigrateValues, io: MigrateIO): Promise<number> {
  const source = positionals[0];

  if (source !== 'contentful') {
    io.err(`Tell me what to migrate from: \`mojimoto migrate contentful\`.${source ? ` "${source}" is not something I know.` : ''}`);

    return 1;
  }

  const endpoint = (values.endpoint ?? io.env.MOJIMOTO_ENDPOINT ?? 'https://mojimoto.com/api/v1').replace(/\/+$/, '');
  const project = values.project ?? io.env.MOJIMOTO_PROJECT;
  const token = values.token ?? io.env.MOJIMOTO_TOKEN;

  const missing = [!project && '--project (or MOJIMOTO_PROJECT)', !token && '--token (or MOJIMOTO_TOKEN)'].filter(Boolean);

  if (missing.length > 0) {
    io.err(`Missing required option(s):\n  ${missing.join('\n  ')}`);

    return 1;
  }

  const agents = parseAgents(values.agent);

  if (typeof agents === 'string') {
    io.err(agents);

    return 1;
  }

  const siteRoot = endpoint.replace(/\/api\/v1\/?$/, '');
  const url = `${endpoint}/${project}/migrations/contentful?include=ids`;

  let response: Response;

  try {
    response = await io.fetch(url, { headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' } });
  } catch (error) {
    io.err(`Could not reach ${url}\n  ${(error as Error).message}`);

    return 1;
  }

  if (response.status === 404) {
    io.err(
      `Nothing has been imported from Contentful into "${project}" yet.\n` +
        `  Import the space first: open the project in Mojimoto, go to Get started and choose Import from Contentful.\n` +
        `  Then run this again.`,
    );

    return 1;
  }

  if (!response.ok) {
    io.err(`Request failed (${response.status} ${response.statusText}) for ${url}`);

    return 1;
  }

  const map = (await response.json()) as ContentfulMap;
  const findings = await scan(map, io);

  const brief = briefMarkdown(map, findings, project!);
  const skill = await downloadSkill(siteRoot, io);
  const overwrite = values.force ?? false;

  const writeFile = async (path: string, contents: string, alwaysOverwrite: boolean) => {
    const absolute = resolve(io.cwd, path);
    const exists = (await io.read(absolute)) !== null;

    if (exists && !overwrite && !alwaysOverwrite) {
      io.out(`• Skipped ${path} (already exists; pass --force to overwrite).`);

      return;
    }

    await io.write(absolute, contents);
    io.out(`✓ Wrote ${path}`);
  };

  const wants = (agent: Agent) => agents.includes(agent);

  if (wants('claude')) {
    await writeFile('.claude/skills/mojimoto-from-contentful/SKILL.md', skill, false);
    await writeFile('.claude/skills/mojimoto-from-contentful/reference/contentful-map.md', brief, true);
  }

  if (wants('cursor')) {
    const rule = `---\ndescription: Moving this site's code from Contentful to Mojimoto\nalwaysApply: false\n---\n\n${withoutFrontMatter(skill)}\n${brief}`;

    await writeFile('.cursor/rules/mojimoto-from-contentful.mdc', rule, true);
  }

  if (wants('codex')) {
    await writeFile('CONTENTFUL-MIGRATION.md', `${withoutFrontMatter(skill)}\n${brief}`, true);
  }

  await addConnection(endpoint, project!, token!, io);

  const typeCount = map.content_types.length;
  const fileCount = findings.files.length;

  io.out(
    `\n"${map.space_name ?? map.space}": ${typeCount} content type${typeCount === 1 ? '' : 's'} mapped. ` +
      `${fileCount} file${fileCount === 1 ? '' : 's'} in this repository talk${fileCount === 1 ? 's' : ''} to Contentful` +
      `${findings.ids.length > 0 ? `, and ${findings.ids.length} Contentful id${findings.ids.length === 1 ? ' is' : 's are'} written into the code` : ''}.`,
  );

  for (const finding of findings.files.slice(0, 12)) {
    io.out(`  ${finding.file}`);
  }

  if (fileCount > 12) {
    io.out(`  ...and ${fileCount - 12} more, all listed in the brief.`);
  }

  io.out(
    `\nNext steps:\n` +
      `  1. ${await installCommand(findings.packages, io)}\n` +
      `  2. Tell your coding agent:\n` +
      `     "Move this site from Contentful to Mojimoto. Follow the mojimoto-from-contentful ${wants('claude') ? 'skill' : 'brief'} and use its map for every id."\n` +
      `  3. Check the site, then remove Contentful's packages and environment variables.\n` +
      `  Doing it by hand? ${siteRoot}/docs/tools/importing-from-contentful has every call and shape.`,
  );

  return 0;
}
