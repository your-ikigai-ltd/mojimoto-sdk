# @mojimoto/nuxt

Nuxt 3 module for Mojimoto. Auto-configures a delivery client, exposes SSR-friendly composables,
and registers `<MojiRichText>` & friends as global components.

```bash
npm i @mojimoto/nuxt
```

## Setup

```ts
// nuxt.config.ts
export default defineNuxtConfig({
  modules: ['@mojimoto/nuxt'],
  mojimoto: {
    endpoint: 'https://mojimoto.com/api/v1',
    project: 'decentenergy',
    // token: '…'  // prefer the MOJIMOTO_TOKEN env var (see below)
  },
});
```

Configure via env vars (recommended) instead of hardcoding:

```bash
MOJIMOTO_ENDPOINT="https://mojimoto.com/api/v1"
MOJIMOTO_PROJECT="decentenergy"
MOJIMOTO_TOKEN="your-read-token"
```

### Options

| Option | Env fallback | Description |
| --- | --- | --- |
| `endpoint` | `MOJIMOTO_ENDPOINT` | Delivery endpoint. |
| `project` | `MOJIMOTO_PROJECT` | Project slug. |
| `token` | `MOJIMOTO_TOKEN` | **Read** token. |
| `lang` | — | Default locale. |
| `preview` | — | Request drafts by default. |
| `edit` | - | Let people with a login [edit the site from the site](#editing-on-the-site) (default `false`). |
| `components` | — | Register global components (default `true`). |

> **Token visibility:** the read token is placed in **public** runtime config, so it's available
> for client-side navigation — exactly like a Contentful CDN token. Use a read-only token. For
> preview, see below.

## Composables (auto-imported, SSR)

These wrap Nuxt's `useAsyncData`: content is fetched on the server, serialized into the payload,
and hydrated on the client.

```vue
<script setup lang="ts">
// depth controls how many levels of linked entries are inlined (1–3, default 1).
// A page composed of section entries wants depth 2 so sections' own references resolve.
const { data: home } = await useMojiDocument('page', 'home', { depth: 2 });
const { data: posts } = await useMojiQuery({ type: 'blog_post', perPage: 12 });

// Raw client for imperative use:
const cms = useMojimoto();
</script>

<template>
  <article v-if="home">
    <MojiImage :field="home.data.background_image" alt="" />
    <MojiRichText :field="home.data.body" />
  </article>
</template>
```

Pass an explicit cache key as the last argument when you need control:
`useMojiQuery({ type: 'blog_post' }, 'all-posts')`.

## Typed content

```ts
import type { MojimotoDocument } from '@mojimoto/client';
import type { MarketingPageData } from '~/mojimoto.generated';

const { data } = await useMojiDocument<MojimotoDocument<'marketing_page', MarketingPageData>>(
  'marketing_page',
  'home',
);
```

## Preview / draft mode

The module enables preview when the `preview` option is set, or when a `mojimoto_preview` cookie
equals `'1'`. Add small server routes to toggle it, then point your Mojimoto project's preview
URL at `/api/preview`:

```ts
// server/api/preview.get.ts
export default defineEventHandler((event) => {
  const { secret, redirect } = getQuery(event);
  if (secret !== process.env.MOJIMOTO_PREVIEW_SECRET) {
    throw createError({ statusCode: 401 });
  }
  setCookie(event, 'mojimoto_preview', '1', { httpOnly: false, path: '/' });
  return sendRedirect(event, (redirect as string) ?? '/');
});

// server/api/preview/exit.get.ts
export default defineEventHandler((event) => {
  deleteCookie(event, 'mojimoto_preview');
  return sendRedirect(event, '/');
});
```

> Use a **preview-capable** token (`MOJIMOTO_TOKEN`) so draft requests are authorized.

## Editing on the site

Let people with a login [edit your site from your site](https://mojimoto.com/docs/concepts/editing-on-your-site):

```ts
// nuxt.config.ts
export default defineNuxtConfig({
  modules: ['@mojimoto/nuxt'],
  mojimoto: { edit: true },
});
```

The module adds the editor's script, reads the editor's cookie on the server and in the browser, and
fetches again in place when something changes. A page drawn on the server for somebody who is editing
is sent with `Cache-Control: private, no-store`. Put `data-moji` on your sections so they can be moved,
and on pictures you print without `<MojiImage>`:

```vue
<section v-for="section in page.data.sections" :key="section.id" :data-moji="section._edit">
```

Pages that are prerendered, or held by an `swr` or `isr` route rule, are the same for everybody and
do not show drafts.

The module has no options for `data-enter`, `data-exit` or a nonce. To use them, put the script tag in
`app.head` yourself, and the module leaves it be.

## License

MIT © Your Ikigai Ltd
