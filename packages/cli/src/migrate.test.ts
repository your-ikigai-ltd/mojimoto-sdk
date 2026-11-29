import { describe, expect, it, vi } from 'vitest';
import { briefMarkdown, type ContentfulMap, idsIn, packagesFor, usesIn } from './migrate';
import { run } from './run';

const map: ContentfulMap = {
  space: 'space1',
  space_name: 'Bakery',
  imported_at: '2026-11-29T14:02:11+00:00',
  locales: [
    { contentful: 'en-US', mojimoto: 'en-us', default: true },
    { contentful: 'fr-FR', mojimoto: null, default: false },
  ],
  content_types: [
    {
      contentful: 'blogPost',
      mojimoto: 'blog_post',
      name: 'Blog post',
      format: 'page',
      fields: [
        { contentful: 'title', mojimoto: 'title', was: 'Symbol', type: 'symbol', localized: true },
        { contentful: 'heroImage', mojimoto: 'hero_image', was: 'Link<Asset>', type: 'media', localized: false },
      ],
    },
    { contentful: 'siteSettings', mojimoto: 'site_settings', name: 'Site settings', format: 'single', fields: [] },
  ],
  entries: {
    '5KsDBWseXY6QegucYAoacS': { id: 42, type: 'blog_post', uid: 'hello' },
    '2wKn6yEnZewu2SCCkus4as': { id: 7, type: 'site_settings', uid: null },
  },
  assets: {
    '3wtvPBbBjiMKqKKga8I2Cu': { id: 9, url: 'https://files.example/hero.jpg' },
    '6mkTLcyeawQiuMcyOcQyqM': { id: null, url: 'https://videos.ctfassets.net/space1/film.mp4' },
  },
};

const skill = '---\nname: mojimoto-from-contentful\ndescription: Move a site. Use when asked.\n---\n\n# Moving a site\n';

function site(initial: Record<string, string> = {}, mapResponse: () => Response = () => Response.json(map)) {
  const files = new Map(Object.entries(initial).map(([path, contents]) => [`/site/${path}`, contents]));
  const logs: string[] = [];
  const errors: string[] = [];

  const fetch = vi.fn(async (url: string | URL | Request) => {
    const address = String(url);

    if (address.includes('/migrations/contentful')) {
      return mapResponse();
    }

    if (address.includes('/.well-known/agent-skills/')) {
      return new Response(skill, { status: 200 });
    }

    return new Response('', { status: 404 });
  });

  return {
    files,
    logs,
    errors,
    fetch,
    io: {
      out: (message: string) => logs.push(message),
      err: (message: string) => errors.push(message),
      write: async (path: string, contents: string) => {
        files.set(path, contents);
      },
      read: async (path: string) => files.get(path) ?? null,
      exists: (path: string) => files.has(path),
      list: async () => [...files.keys()],
      env: {},
      cwd: '/site',
      fetch: fetch as unknown as typeof globalThis.fetch,
    },
  };
}

const nextSite = {
  'package.json': JSON.stringify({ dependencies: { next: '15.0.0', react: '19.0.0', contentful: '^10.0.0', '@contentful/rich-text-react-renderer': '^15.0.0' } }),
  'pnpm-lock.yaml': '',
  'lib/contentful.ts': `import { createClient } from 'contentful'\nexport const client = createClient({ space: process.env.CONTENTFUL_SPACE_ID!, accessToken: process.env.CONTENTFUL_ACCESS_TOKEN! })\n`,
  'app/page.tsx': `import { client } from '@/lib/contentful'\nconst settings = await client.getEntry('2wKn6yEnZewu2SCCkus4as')\nexport default () => <h1>{settings.fields.siteName}</h1>\n`,
  'components/Body.tsx': `import { documentToReactComponents } from '@contentful/rich-text-react-renderer'\nexport const Body = ({ post }) => documentToReactComponents(post.fields.body)\n`,
  'components/Button.tsx': `export const Button = ({ form }) => <button>{form.fields.label}</button>\n`,
  'next.config.js': `module.exports = { images: { remotePatterns: [{ hostname: 'images.ctfassets.net' }] } }\n`,
  '.env.local': 'CONTENTFUL_SPACE_ID=space1\nCONTENTFUL_ACCESS_TOKEN=secret-delivery-key\n',
};

describe('what a file does with Contentful', () => {
  it('spots the client, the renderers and the addresses', () => {
    expect(usesIn('lib/cms.ts', `import { createClient } from 'contentful'`)).toEqual(['imports `contentful`']);
    expect(usesIn('lib/cms.js', `const contentful = require("contentful")`)).toEqual(['imports `contentful`']);
    expect(usesIn('a.tsx', `import { BLOCKS } from '@contentful/rich-text-types'`)).toEqual(['imports `@contentful/rich-text-types`']);
    expect(usesIn('q.ts', 'fetch(`https://graphql.contentful.com/content/v1/spaces/${id}`)')).toEqual(['calls the GraphQL API']);
    expect(usesIn('next.config.js', `hostname: 'images.ctfassets.net'`)).toEqual(["names Contentful's file host"]);
  });

  it('does not take a package that only starts with contentful for the client', () => {
    expect(usesIn('a.ts', `import x from 'contentful-export'`)).toEqual([]);
  });

  it('names the variables an env file sets and never their values', () => {
    const uses = usesIn('.env.local', 'CONTENTFUL_SPACE_ID=space1\nCONTENTFUL_ACCESS_TOKEN=secret-delivery-key\n');

    expect(uses).toEqual(['sets CONTENTFUL_SPACE_ID, CONTENTFUL_ACCESS_TOKEN']);
    expect(uses.join()).not.toContain('secret');
  });

  it('finds ids pasted into the code and says where each went', () => {
    const found = idsIn('app/page.tsx', `getEntry('5KsDBWseXY6QegucYAoacS'); getEntry("2wKn6yEnZewu2SCCkus4as"); img('6mkTLcyeawQiuMcyOcQyqM'); other('aaaaaaaaaaaaaaaaaaaaaa')`, map);

    expect(found.map((finding) => finding.contentful)).toEqual(['5KsDBWseXY6QegucYAoacS', '2wKn6yEnZewu2SCCkus4as', '6mkTLcyeawQiuMcyOcQyqM']);
    expect(found[0]!.now).toContain("cms.byUid('blog_post', 'hello')");
    expect(found[1]!.now).toContain("cms.first({ type: 'site_settings' })");
    expect(found[2]!.now).toContain('not copied');
  });

  it('picks the packages for the framework the site uses', () => {
    expect(packagesFor(JSON.stringify({ dependencies: { next: '15' } }))).toEqual(['@mojimoto/client', '@mojimoto/next', '@mojimoto/react']);
    expect(packagesFor(JSON.stringify({ devDependencies: { nuxt: '3' } }))).toEqual(['@mojimoto/nuxt']);
    expect(packagesFor(JSON.stringify({ dependencies: { vue: '3' } }))).toEqual(['@mojimoto/client', '@mojimoto/vue']);
    expect(packagesFor(null)).toEqual(['@mojimoto/client']);
    expect(packagesFor('not json')).toEqual(['@mojimoto/client']);
  });
});

describe('the brief', () => {
  it('lists every id as it was and as it is now', () => {
    const brief = briefMarkdown(map, { files: [], ids: [], packages: ['@mojimoto/client'] }, 'acme');

    expect(brief).toContain('"Bakery" (`space1`)');
    expect(brief).toContain('on 2026-11-29');
    expect(brief).toContain('| `en-US` | `en-us` | default |');
    expect(brief).toContain('| `fr-FR` | not imported |  |');
    expect(brief).toContain('| `blogPost` | `blog_post` | Blog post | page |');
    expect(brief).toContain('### `blogPost` is now `blog_post`');
    expect(brief).toContain('| `fields.heroImage` | `data.hero_image` | Link<Asset> | `media` |  |');
    expect(brief).toContain('| `fields.title` | `data.title` | Symbol | `symbol` | translated |');
    expect(brief).toContain('1 file(s) could not be copied');
    expect(brief).toContain('https://videos.ctfassets.net/space1/film.mp4');
    expect(brief).toContain('Nothing was found. Check that this is the right repository.');
  });
});

describe('migrate contentful', () => {
  it('needs to be told what to migrate from', async () => {
    const repo = site();

    expect(await run(['migrate'], repo.io)).toBe(1);
    expect(repo.errors.join()).toContain('mojimoto migrate contentful');

    expect(await run(['migrate', 'wordpress', '--project', 'acme', '--token', 't'], repo.io)).toBe(1);
    expect(repo.errors.join()).toContain('"wordpress" is not something I know');
  });

  it('needs a project and a token', async () => {
    const repo = site();

    expect(await run(['migrate', 'contentful'], repo.io)).toBe(1);
    expect(repo.errors.join()).toContain('--project');
    expect(repo.errors.join()).toContain('--token');
  });

  it('says to import the space first when nothing has been imported', async () => {
    const repo = site(nextSite, () => Response.json({ message: 'Nothing has been imported' }, { status: 404 }));

    expect(await run(['migrate', 'contentful', '--project', 'acme', '--token', 'mjmt_read'], repo.io)).toBe(1);
    expect(repo.errors.join()).toContain('Import the space first');
    expect(repo.files.has('/site/CONTENTFUL-MIGRATION.md')).toBe(false);
  });

  it('asks for the map with the token, ids included', async () => {
    const repo = site(nextSite);

    await run(['migrate', 'contentful', '--project', 'acme', '--token', 'mjmt_read', '--endpoint', 'https://cms.test/api/v1/'], repo.io);

    expect(repo.fetch).toHaveBeenCalledWith('https://cms.test/api/v1/acme/migrations/contentful?include=ids', {
      headers: { Authorization: 'Bearer mjmt_read', Accept: 'application/json' },
    });
    expect(repo.fetch).toHaveBeenCalledWith('https://cms.test/.well-known/agent-skills/mojimoto-from-contentful/SKILL.md');
  });

  it('writes the skill and a brief for every agent', async () => {
    const repo = site(nextSite);

    expect(await run(['migrate', 'contentful', '--project', 'acme', '--token', 'mjmt_read'], repo.io)).toBe(0);

    expect(repo.files.get('/site/.claude/skills/mojimoto-from-contentful/SKILL.md')).toBe(skill);

    const brief = repo.files.get('/site/.claude/skills/mojimoto-from-contentful/reference/contentful-map.md')!;

    expect(brief).toContain('| `lib/contentful.ts` | imports `contentful`; reads CONTENTFUL_SPACE_ID, CONTENTFUL_ACCESS_TOKEN |');
    expect(brief).toContain('| `components/Body.tsx` | imports `@contentful/rich-text-react-renderer`;');
    expect(brief).toContain('| `.env.local` | sets CONTENTFUL_SPACE_ID, CONTENTFUL_ACCESS_TOKEN |');
    expect(brief).toContain("| `next.config.js` | names Contentful's file host |");
    expect(brief).toContain('| `package.json` | depends on `contentful`; depends on `@contentful/rich-text-react-renderer` |');
    expect(brief).toContain("| `app/page.tsx` | `2wKn6yEnZewu2SCCkus4as` | entry 7: `cms.first({ type: 'site_settings' })`");
    expect(brief).toContain('Install: `@mojimoto/client @mojimoto/next @mojimoto/react`');
    expect(brief).not.toContain('secret-delivery-key');
    // A `.fields.` in a file with nothing else to do with Contentful is not listed.
    expect(brief).not.toContain('components/Button.tsx');

    const rule = repo.files.get('/site/.cursor/rules/mojimoto-from-contentful.mdc')!;

    expect(rule.startsWith('---\ndescription:')).toBe(true);
    expect(rule).toContain('# Moving a site');
    expect(rule).toContain('### `blogPost` is now `blog_post`');
    expect(rule.match(/^---$/gm)).toHaveLength(2);

    expect(repo.files.get('/site/CONTENTFUL-MIGRATION.md')).toContain('# Contentful to Mojimoto: where everything went');
  });

  it('adds the connection beside what the env file already holds', async () => {
    const repo = site(nextSite);

    await run(['migrate', 'contentful', '--project', 'acme', '--token', 'mjmt_read'], repo.io);

    expect(repo.files.get('/site/.env.local')).toBe(
      'CONTENTFUL_SPACE_ID=space1\nCONTENTFUL_ACCESS_TOKEN=secret-delivery-key\n' +
        'MOJIMOTO_ENDPOINT=https://mojimoto.com/api/v1\nMOJIMOTO_PROJECT=acme\nMOJIMOTO_TOKEN=mjmt_read\n',
    );

    await run(['migrate', 'contentful', '--project', 'acme', '--token', 'mjmt_read'], repo.io);

    expect(repo.files.get('/site/.env.local')!.match(/MOJIMOTO_PROJECT=/g)).toHaveLength(1);
    expect(repo.logs.join('\n')).toContain('.env.local already has the Mojimoto connection');
  });

  it('makes an env file when the site has none', async () => {
    const repo = site({ 'package.json': '{}' });

    await run(['migrate', 'contentful', '--project', 'acme', '--token', 'mjmt_read'], repo.io);

    expect(repo.files.get('/site/.env.local')).toBe('MOJIMOTO_ENDPOINT=https://mojimoto.com/api/v1\nMOJIMOTO_PROJECT=acme\nMOJIMOTO_TOKEN=mjmt_read\n');
  });

  it('says what it found and what to do next', async () => {
    const repo = site(nextSite);

    await run(['migrate', 'contentful', '--project', 'acme', '--token', 'mjmt_read'], repo.io);

    const said = repo.logs.join('\n');

    expect(said).toContain('"Bakery": 2 content types mapped. 6 files in this repository talk to Contentful, and 1 Contentful id is written into the code.');
    expect(said).toContain('lib/contentful.ts');
    expect(said).toContain('pnpm add @mojimoto/client @mojimoto/next @mojimoto/react');
    expect(said).toContain('Move this site from Contentful to Mojimoto.');
    expect(said).toContain('https://mojimoto.com/docs/tools/importing-from-contentful');
  });

  it('keeps a skill that was edited, and always refreshes the map', async () => {
    const repo = site({ ...nextSite, '.claude/skills/mojimoto-from-contentful/SKILL.md': 'mine', '.claude/skills/mojimoto-from-contentful/reference/contentful-map.md': 'old' });

    await run(['migrate', 'contentful', '--project', 'acme', '--token', 'mjmt_read', '--agent', 'claude'], repo.io);

    expect(repo.files.get('/site/.claude/skills/mojimoto-from-contentful/SKILL.md')).toBe('mine');
    expect(repo.files.get('/site/.claude/skills/mojimoto-from-contentful/reference/contentful-map.md')).toContain('where everything went');
    expect(repo.files.has('/site/.cursor/rules/mojimoto-from-contentful.mdc')).toBe(false);
    expect(repo.files.has('/site/CONTENTFUL-MIGRATION.md')).toBe(false);

    await run(['migrate', 'contentful', '--project', 'acme', '--token', 'mjmt_read', '--agent', 'claude', '--force'], repo.io);

    expect(repo.files.get('/site/.claude/skills/mojimoto-from-contentful/SKILL.md')).toBe(skill);
  });

  it('still writes a skill when it cannot be downloaded', async () => {
    const repo = site(nextSite);

    repo.fetch.mockImplementation(async (url: string | URL | Request) =>
      String(url).includes('/migrations/contentful') ? Response.json(map) : new Response('', { status: 500 }),
    );

    expect(await run(['migrate', 'contentful', '--project', 'acme', '--token', 'mjmt_read'], repo.io)).toBe(0);
    expect(repo.files.get('/site/.claude/skills/mojimoto-from-contentful/SKILL.md')).toContain('It could not be downloaded');
  });
});
