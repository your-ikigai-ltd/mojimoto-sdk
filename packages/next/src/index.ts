import { createClient, EDIT_COOKIE, isEditToken, type MojimotoClient, type MojimotoClientOptions } from '@mojimoto/client';

export type { MojimotoClient } from '@mojimoto/client';
export { MojimotoError } from '@mojimoto/client';

export interface NextClientOptions extends MojimotoClientOptions {
  /**
   * Next.js cache revalidation in seconds, or `false` to cache indefinitely.
   * Applied to every request via the `next` fetch option.
   */
  revalidate?: number | false;
  /** Cache tags for on-demand revalidation with `revalidateTag()`. */
  tags?: string[];
}

/**
 * Create a delivery client tuned for the Next.js App Router. Requests flow
 * through the framework `fetch`, so they participate in the Data Cache and
 * `revalidate`/`revalidateTag` work as expected in Server Components.
 *
 * ```ts
 * // lib/cms.ts
 * import { createMojimotoClient } from '@mojimoto/next';
 *
 * export const cms = createMojimotoClient({
 *   endpoint: process.env.MOJIMOTO_ENDPOINT!,
 *   project: 'decentenergy',
 *   token: process.env.MOJIMOTO_TOKEN!,
 *   revalidate: 60,
 *   tags: ['cms'],
 * });
 * ```
 */
export function createMojimotoClient(options: NextClientOptions): MojimotoClient {
  const { revalidate, tags, fetch: customFetch, ...rest } = options;
  const baseFetch = customFetch ?? globalThis.fetch;

  const instrumented: typeof fetch = (input, init) => {
    const isUncached = init?.cache === 'no-store';

    return baseFetch(input, {
      ...init,
      // `next` is a Next.js extension to RequestInit.
      ...(isUncached ? {} : { next: { revalidate, tags } }),
    } as RequestInit);
  };

  return createClient({ ...rest, fetch: instrumented });
}

/**
 * Like {@link createMojimotoClient}, but reads Next.js Draft Mode to decide
 * whether to request preview (draft) content. Call from a Server Component or
 * route handler. Requires a token with the `preview` ability when drafts are on,
 * unless they are on because somebody is editing the site: their own sign-in
 * is used for that (see `createEditHandler`).
 *
 * ```ts
 * const cms = await createDraftAwareClient({ endpoint, project, token });
 * const page = await cms.byUid('marketing_page', 'home');
 * ```
 */
export async function createDraftAwareClient(options: NextClientOptions): Promise<MojimotoClient> {
  // Imported lazily so the module stays usable outside a request scope.
  const { cookies, draftMode } = await import('next/headers');
  const { isEnabled } = await draftMode();

  if (!isEnabled) {
    return createMojimotoClient({ ...options, preview: false });
  }

  // Asking for cookies makes a page dynamic, so only a page in Draft Mode does.
  const editToken = (await cookies()).get(EDIT_COOKIE)?.value;

  return createMojimotoClient({
    ...options,
    // Once a sign-in or a review link has run out, what is left is the published site.
    preview: !isEditToken(editToken),
    editToken,
    // Drafts must never be cached across requests.
    revalidate: 0,
  });
}
