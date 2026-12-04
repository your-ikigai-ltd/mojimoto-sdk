/** The cookie that says somebody is editing the site, or reviewing it, in this browser. */
export const EDIT_COOKIE = 'mojimoto_edit';

/** The event the editor sends when the page should fetch its content again. */
export const REFRESH_EVENT = 'mojimoto:refresh';

const EDIT_TOKEN = /^mj(ed|rv)_\w+$/;
const EDIT_MARK = /⁤[​‌⁠⁣]*⁤/g;

/** Whether a value is a token from the edit cookie, rather than something else left in it. */
export function isEditToken(value: unknown): value is string {
  return typeof value === 'string' && EDIT_TOKEN.test(value);
}

/** Whether a token is a link somebody was sent to sign a release off, rather than an editor's own sign-in. */
export function isReviewToken(value: unknown): value is string {
  return isEditToken(value) && value.startsWith('mjrv_');
}

/** Node's request headers, as `IncomingMessage` and Express have them. */
type NodeHeaders = Record<string, string | string[] | undefined>;

/** Anything a server framework hands you that carries the `Cookie` header. */
export type CookieSource = Request | { headers: Headers | NodeHeaders } | string | null | undefined;

/**
 * The editor's token, from a request or a `Cookie` header. Returns `undefined`
 * for an ordinary visitor. Takes a `Request`, a Node or Express request, or
 * the header itself.
 *
 * ```ts
 * const cms = createClient({ endpoint, project, token, editToken: editTokenFrom(request) });
 * ```
 */
export function editTokenFrom(source: CookieSource): string | undefined {
  for (const pair of (cookieHeaderOf(source) ?? '').split(';')) {
    const [name, value] = pair.trim().split('=');

    if (name === EDIT_COOKIE && isEditToken(value)) {
      return value;
    }
  }

  return undefined;
}

function cookieHeaderOf(source: CookieSource): string | undefined {
  if (typeof source === 'string') {
    return source;
  }

  const headers = source?.headers;

  if (!headers) {
    return undefined;
  }

  if (typeof (headers as Headers).get === 'function') {
    return (headers as Headers).get('cookie') ?? undefined;
  }

  const cookie = (headers as NodeHeaders).cookie;

  return Array.isArray(cookie) ? cookie.join('; ') : cookie;
}

/** The editor's token, when the site fetches its content in the browser. */
export function browserEditToken(): string | undefined {
  return typeof document === 'undefined' ? undefined : editTokenFrom(document.cookie);
}

/**
 * Text as a visitor reads it. While somebody is editing, text carries an
 * invisible mark saying where it came from, which matters only to code that
 * compares it, measures it or turns it into a slug.
 */
export function stripEditMarks(text: string): string {
  return text.replace(EDIT_MARK, '');
}

/** Whether anything in a value carries an edit mark. */
export function hasEditMarks(value: unknown): boolean {
  if (typeof value === 'string') {
    return value.includes('⁤');
  }

  if (typeof value !== 'object' || value === null) {
    return false;
  }

  return Object.values(value).some(hasEditMarks);
}
