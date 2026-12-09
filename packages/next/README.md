# @mojimoto/next

Next.js App Router helpers for Mojimoto: a cache-aware delivery client and Draft Mode preview
wiring. Pair with [`@mojimoto/react`](../react) for the render components.

```bash
npm i @mojimoto/next @mojimoto/react
```

> App Router only. For the Pages Router, use [`@mojimoto/client`](../client) directly.

## Cache-aware client

Requests flow through the Next.js `fetch`, so they participate in the Data Cache. Set
`revalidate` (ISR) and `tags` (on-demand revalidation) once on the client:

```ts
// lib/cms.ts
import { createMojimotoClient } from '@mojimoto/next';

export const cms = createMojimotoClient({
  endpoint: process.env.MOJIMOTO_ENDPOINT!,
  project: 'decentenergy',
  token: process.env.MOJIMOTO_TOKEN!,
  revalidate: 60,      // re-fetch at most every 60s
  tags: ['cms'],       // revalidateTag('cms') to purge on publish
});
```

Use it from any Server Component:

```tsx
// app/[uid]/page.tsx
import { notFound } from 'next/navigation';
import { MojiRichText } from '@mojimoto/react';
import { cms } from '@/lib/cms';

export default async function Page({ params }: { params: Promise<{ uid: string }> }) {
  const { uid } = await params;
  const doc = await cms.byUid('marketing_page', uid);
  if (!doc) notFound();
  return <MojiRichText field={doc.data.body} linkResolver={(l) => `/${l.uid}`} />;
}
```

### On-demand revalidation (webhook)

Wire a Mojimoto publish webhook to a route that purges the tag:

```ts
// app/api/revalidate/route.ts
import { revalidateTag } from 'next/cache';

export async function POST(request: Request) {
  // verify your webhook secret here…
  revalidateTag('cms');
  return Response.json({ revalidated: true });
}
```

## Draft Mode (preview)

`createDraftAwareClient` reads Next.js Draft Mode and requests drafts (and bypasses the cache)
when it's enabled.

```tsx
import { createDraftAwareClient } from '@mojimoto/next';

export default async function Page({ params }) {
  const cms = await createDraftAwareClient({
    endpoint: process.env.MOJIMOTO_ENDPOINT!,
    project: 'decentenergy',
    token: process.env.MOJIMOTO_TOKEN!,   // needs the preview ability, unless only editors on the site see drafts
    revalidate: 60,
  });
  const doc = await cms.byUid('marketing_page', (await params).uid);
  // …
}
```

Add the preview route handlers and point your Mojimoto project's preview URL at `/api/preview`:

```ts
// app/api/preview/route.ts
import { createPreviewHandler } from '@mojimoto/next/preview';
export const GET = createPreviewHandler({ secret: process.env.MOJIMOTO_PREVIEW_SECRET! });

// app/api/preview/exit/route.ts
import { createExitPreviewHandler } from '@mojimoto/next/preview';
export const GET = createExitPreviewHandler({ defaultRedirect: '/' });
```

Then visit `…/api/preview?secret=…&redirect=/your-path` to enter preview, and
`…/api/preview/exit` to leave.

## Editing on the site

Let people with a login [edit your site from your site](https://mojimoto.com/docs/concepts/editing-on-your-site).
Put the editor in your root layout:

```tsx
// app/layout.tsx
import { MojimotoEdit } from '@mojimoto/next/edit';

<MojimotoEdit endpoint={process.env.MOJIMOTO_ENDPOINT!} project="decentenergy" />
```

Add the route that turns Draft Mode on for them, and off when they stop:

```ts
// app/api/mojimoto/edit/route.ts
import { createEditHandler } from '@mojimoto/next/preview';

export const POST = createEditHandler({
  endpoint: process.env.MOJIMOTO_ENDPOINT!,
  project: 'decentenergy',
  token: process.env.MOJIMOTO_TOKEN!,
});
```

And fetch with `createDraftAwareClient`. Somebody editing reads drafts with their own token, so the
site's own does not need the preview ability. Pages stay static for visitors: cookies are only read
while Draft Mode is on.

`token` is what lets sign-off links show a release on the site. Give it the **same** token as
`createDraftAwareClient`, and make it one that **cannot** read drafts. Draft Mode is a cookie of its
own, so somebody who was sent one release and then cleared the `mojimoto_edit` cookie would be left in
Draft Mode with the site's token. The handler checks, and refuses review links with a `403` if that
token can read drafts. Leave `token` out to refuse them all, such as when you keep a preview token for
the Draft Mode route above.

Set each page type's **Preview path** to where its pages really are, such as `/{uid}`, not to a
preview route: the editor reads it to know which entry a page is.

## License

MIT © Your Ikigai Ltd
