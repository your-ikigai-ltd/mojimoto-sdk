# @mojimoto/client

Typed, dependency-light client for the **Mojimoto** content delivery API. Works in any
environment with `fetch` (Node 18+, browsers, edge runtimes, Deno, Bun).

```bash
npm i @mojimoto/client
```

## Create a client

```ts
import { createClient } from '@mojimoto/client';

const cms = createClient({
  endpoint: 'https://mojimoto.com/api/v1', // your delivery endpoint
  project: 'decentenergy',                          // project slug
  token: process.env.MOJIMOTO_TOKEN!,               // read token
});
```

### Options

| Option | Type | Description |
| --- | --- | --- |
| `endpoint` | `string` | **Required.** Base delivery endpoint (no trailing project slug). |
| `project` | `string` | **Required.** Project slug. |
| `token` | `string` | **Required.** Read token (`preview` ability for drafts). |
| `lang` | `string` | Default locale applied when a call omits one. |
| `preview` | `boolean` | Request drafts (`?ref=preview`) by default. |
| `fetch` | `typeof fetch` | Custom fetch (e.g. for Node < 18 or instrumentation). |
| `headers` | `Record<string,string>` | Extra headers merged into every request. |
| `editToken` | `string \| () => string` | Somebody [editing the site from the site](#editing-on-the-site). |
| `retry` | `number \| RetryOptions` | Retry transient failures (429/5xx, network) with exponential backoff. Off by default. |

```ts
// Retry up to 4 times with backoff (honours Retry-After and AbortSignal).
const cms = createClient({ ...opts, retry: { attempts: 4, backoffMs: 300 } });
```

## Methods

```ts
// List a single page; returns the full paginated envelope.
const { results, total_pages } = await cms.query({ type: 'blog_post', page: 1, perPage: 20 });

// Fetch every page and flatten (uses per_page=100 internally).
const allPosts = await cms.all({ type: 'blog_post' });

// First match for a query, or null.
const latest = await cms.first({ type: 'blog_post' });

// First document of a type with a given uid, or null.
const home = await cms.byUid('marketing_page', 'home');

// A single document by numeric id (throws MojimotoError if missing).
const doc = await cms.byId(42);
```

Every method accepts per-call `lang`, `preview`, and an `AbortSignal`:

```ts
const controller = new AbortController();
const posts = await cms.query({ type: 'blog_post', lang: 'fr-fr', signal: controller.signal });
```

List queries also accept `sort` — a document column (`id`, `uid`, `created_at`, `updated_at`),
prefixed with `-` for descending:

```ts
const newest = await cms.query({ type: 'blog_post', sort: '-updated_at' });
```

### Reference depth

Every method accepts `depth: 1 | 2 | 3` (default `1`) — how many levels of linked entries
(`reference`/`references` fields) the API inlines. Mojimoto pages are typically composed as a
`references` field of section entries, so fetch a page with `depth: 2` when sections have
references of their own:

```ts
const home = await cms.byUid('page', 'home', { depth: 2 });
// home.data.sections → full section documents, in order.
// Beyond the depth budget a link collapses to { id, type, uid }.
```

## Editing on the site

People with a login can [edit your site from your site](https://mojimoto.com/docs/concepts/editing-on-your-site).
While they do, the editor keeps their token in a cookie called `mojimoto_edit`. Pass it as
`editToken` and their requests get drafts, marked with where each piece came from. Everybody else
gets what they always did, and so do they once it has run out.

```ts
import { createClient, editTokenFrom } from '@mojimoto/client';

// On a server: one client for each request.
const cms = createClient({ ...options, editToken: editTokenFrom(request) });
```

```ts
import { browserEditToken, createClient } from '@mojimoto/client';

// In the browser: read on every request.
const cms = createClient({ ...options, editToken: browserEditToken });
```

Text carries an invisible mark while somebody is editing. Code that compares text, measures it or
makes something from it takes the mark off first:

```ts
import { stripEditMarks } from '@mojimoto/client';

const anchor = slugify(stripEditMarks(section.data.heading));
```

| Export | What it does |
| --- | --- |
| `EDIT_COOKIE` | The cookie's name, `mojimoto_edit`. |
| `editTokenFrom(request)` | The token in a `Request`, a Node or Express request, or a `Cookie` header. `undefined` for a visitor. |
| `browserEditToken()` | The token in this browser, or `undefined`. |
| `isEditToken(value)`, `isReviewToken(value)` | Whether all of a value matches `^mj(ed\|rv)_\w+$`, and whether it came from a sign-off link. |
| `stripEditMarks(text)`, `hasEditMarks(value)` | Take the marks off text, or look for them. |
| `REFRESH_EVENT` | The event on `window` that asks the page to fetch its content again. Call `event.preventDefault()` once you have, or the page is reloaded. |

## Verifying webhooks

Mojimoto signs each webhook POST with `X-Mojimoto-Signature`. Verify it before trusting the body:

```ts
import { verifyWebhookSignature, type MojimotoWebhookPayload } from '@mojimoto/client';

const ok = await verifyWebhookSignature({
  body: await req.text(), // the raw body, unparsed
  signature: req.headers.get('x-mojimoto-signature'),
  secret: process.env.MOJIMOTO_WEBHOOK_SECRET!,
});
if (!ok) return new Response('bad signature', { status: 401 });

const payload: MojimotoWebhookPayload = JSON.parse(bodyText);
```

## Typed documents

Every method is generic over the document type and its `data` shape. Define an interface
yourself, or download generated types for your live content model with
[`@mojimoto/cli`](../cli) (`npx @mojimoto/cli types`):

```ts
import type { MojimotoDocument } from '@mojimoto/client';
import type { BlogPostData } from './mojimoto.generated'; // from `npx @mojimoto/cli types`

type BlogPost = MojimotoDocument<'blog_post', BlogPostData>;

const post = await cms.byUid<BlogPost>('blog_post', 'why-switch');
post?.data.title; // ✅ fully typed, including resolved references
```

If `npx @mojimoto/cli` is unavailable, the same file is plain HTTP:

```bash
curl -H "Authorization: Bearer $MOJIMOTO_TOKEN" \
  https://mojimoto.com/api/v1/<project>/types -o mojimoto.generated.ts
```

### Resolved references

`reference` / `references` fields arrive already resolved to the linked document's `data`
(one level deep by default — see [Reference depth](#reference-depth)). Type them with `MojiReference`:

```ts
import type { MojiReference, MojimotoDocument } from '@mojimoto/client';

interface PageData {
  author: MojiReference<MojimotoDocument<'author', AuthorData>>;
  related: MojiReference<MojimotoDocument<'blog_post', BlogPostData>>[];
}
```

## Error handling

Non-2xx responses throw a `MojimotoError`:

```ts
import { MojimotoError } from '@mojimoto/client';

try {
  await cms.byId(999999);
} catch (err) {
  if (err instanceof MojimotoError) {
    console.error(err.status, err.body); // e.g. 404, { message: '…' }
  }
}
```

The token is never included in `err.url`.

## License

MIT © Your Ikigai Ltd
