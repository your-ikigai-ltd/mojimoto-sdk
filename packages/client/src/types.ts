import type { MojiLink, MojiRichText } from '@mojimoto/richtext';

export type { MojiLink, MojiRichText };

/**
 * A `media` field: the file's address and what is known about it, or `null`.
 * `id` is null for a picture given only by its address. Image transforms can
 * be added to `url` as query params once switched on.
 */
export type MojiMedia = {
  id: number | null;
  url: string;
  alt: string | null;
  width: number | null;
  height: number | null;
  content_type: string | null;
  fit: 'cover' | 'contain';
  /** Where this came from. Only there while somebody is editing. */
  _edit?: string;
} | null;

/** A `location` field. */
export type MojiLocation = { lat: number; lon: number } | null;

/**
 * A `reference` field, resolved by the delivery API. Within the depth budget it
 * is the full linked {@link MojimotoDocument}; beyond it, a lightweight stub.
 */
export type MojiReference<T extends MojimotoDocument = MojimotoDocument> =
  | T
  | { id: number; type: string; uid: string | null }
  | null;

/** A single delivered document. `data` is the field map for its content type. */
export interface MojimotoDocument<T extends string = string, D = Record<string, unknown>> {
  id: number;
  uid: string | null;
  type: T;
  lang: string;
  status: 'draft' | 'published';
  published_at: string | null;
  updated_at: string;
  data: D;
  /** Where on the page's entry this came from. Only there while somebody is editing. */
  _edit?: string;
}

/**
 * One block from a blocks field: a section stored inside its entry. Same
 * shape as a document's type and data, so slice zones render either.
 */
export interface MojimotoBlock<T extends string = string, D = Record<string, unknown>> {
  id: string;
  type: T;
  data: D;
  /** Where in its entry this came from. Only there while somebody is editing. */
  _edit?: string;
}

/** Anything a slice zone can render: a referenced entry or an inline block. */
export type MojimotoSlice = MojimotoDocument | MojimotoBlock;

/** The paginated envelope returned by the list endpoint. */
export interface MojimotoListResponse<T extends MojimotoDocument = MojimotoDocument> {
  results: T[];
  page: number;
  per_page: number;
  total_results: number;
  total_pages: number;
  lang: string;
  ref: string;
}

export interface MojimotoClientOptions {
  /** Base delivery endpoint, e.g. `https://cms.example.com/api/v1`. */
  endpoint: string;
  /** Project slug (the path segment after the endpoint). */
  project: string;
  /** Project-scoped API token. Needs the `read` ability (`preview` for drafts). */
  token: string;
  /** Request draft content (`?ref=preview`). Requires a preview-capable token. */
  preview?: boolean;
  /**
   * Somebody editing the site from the site itself: the value of their
   * `mojimoto_edit` cookie. Their requests get drafts, marked with where each
   * piece came from, and anything that goes wrong with them falls back to what
   * every other visitor gets. Pass a function to read it on each request.
   */
  editToken?: string | null | (() => string | null | undefined);
  /** Default locale, applied when a call omits one. */
  lang?: string;
  /** Custom `fetch` implementation (e.g. a framework-instrumented one). */
  fetch?: typeof fetch;
  /** Extra headers merged into every request. */
  headers?: Record<string, string>;
  /**
   * Retry transient failures (HTTP 429 and 5xx, plus network errors) with
   * exponential backoff. Pass a number to set the max attempts, or an object
   * for finer control. Defaults to no retries.
   */
  retry?: number | RetryOptions;
}

export interface RetryOptions {
  /** Maximum attempts, including the first. Default 3. */
  attempts?: number;
  /** Base backoff in ms; doubles each attempt. Default 300. */
  backoffMs?: number;
  /** Cap on a single backoff wait in ms. Default 5000. */
  maxBackoffMs?: number;
}

/** Options accepted by `query`. */
export interface QueryOptions {
  /** Content type api id. */
  type?: string;
  /** Filter by uid. */
  uid?: string;
  /** Locale; overrides the client default. */
  lang?: string;
  /** 1-based page. */
  page?: number;
  /** Page size (server caps at 100). */
  perPage?: number;
  /** Request drafts for this call. */
  preview?: boolean;
  /**
   * Sort by a document column: `id`, `uid`, `created_at`, or `updated_at`.
   * Prefix with `-` for descending, e.g. `-updated_at`. Defaults to `id`.
   */
  sort?: string;
  /**
   * How many levels of linked entries (`reference`/`references` fields) the
   * API inlines. Defaults to 1 (the server clamps to 1–3). Use 2 for the
   * page → sections pattern when sections have references of their own; a
   * link beyond the budget collapses to `{ id, type, uid }`.
   */
  depth?: 1 | 2 | 3;
  /** Abort the request. */
  signal?: AbortSignal;
}

/** Options accepted by single-document fetchers. */
export interface FetchOptions {
  lang?: string;
  preview?: boolean;
  /** Reference resolution depth, 1–3. See {@link QueryOptions.depth}. */
  depth?: 1 | 2 | 3;
  signal?: AbortSignal;
}
