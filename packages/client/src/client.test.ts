import { describe, expect, it, vi } from 'vitest';
import { createClient } from './client';
import { MojimotoError } from './error';
import type { MojimotoListResponse } from './types';

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function page(results: unknown[], page: number, totalPages: number): MojimotoListResponse {
  return {
    results: results as never,
    page,
    per_page: 100,
    total_results: totalPages * 100,
    total_pages: totalPages,
    lang: 'en-gb',
    ref: 'published',
  };
}

const base = {
  endpoint: 'https://cms.test/api/v1',
  project: 'demo',
  token: 'secret-token',
};

describe('createClient', () => {
  it('validates required options', () => {
    expect(() => createClient({ ...base, endpoint: '' })).toThrow(/endpoint/);
    expect(() => createClient({ ...base, project: '' })).toThrow(/project/);
    expect(() => createClient({ ...base, token: '' })).toThrow(/token/);
  });

  it('builds query URLs with filters and auth header', async () => {
    const fetch = vi.fn().mockResolvedValue(jsonResponse(page([], 1, 1)));
    const cms = createClient({ ...base, fetch, lang: 'en-gb' });

    await cms.query({ type: 'page', uid: 'home', perPage: 5 });

    const [url, init] = fetch.mock.calls[0]!;
    expect(url).toBe('https://cms.test/api/v1/demo/documents?type=page&uid=home&lang=en-gb&per_page=5');
    expect((init as RequestInit).headers).toMatchObject({ Authorization: 'Bearer secret-token' });
  });

  it('adds ref=preview when preview is enabled', async () => {
    const fetch = vi.fn().mockResolvedValue(jsonResponse(page([], 1, 1)));
    const cms = createClient({ ...base, fetch, preview: true });
    await cms.query({ type: 'page' });
    expect(fetch.mock.calls[0]![0]).toContain('ref=preview');
  });

  it('byUid returns the first result or null', async () => {
    const doc = { id: 1, uid: 'home', type: 'page', lang: 'en-gb', status: 'published', published_at: null, updated_at: '', data: {} };
    const fetch = vi.fn().mockResolvedValue(jsonResponse(page([doc], 1, 1)));
    const cms = createClient({ ...base, fetch });
    expect(await cms.byUid('page', 'home')).toEqual(doc);

    fetch.mockResolvedValueOnce(jsonResponse(page([], 1, 1)));
    expect(await cms.byUid('page', 'missing')).toBeNull();
  });

  it('all() follows pagination to the last page', async () => {
    const fetch = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse(page([{ id: 1 }, { id: 2 }], 1, 2)))
      .mockResolvedValueOnce(jsonResponse(page([{ id: 3 }], 2, 2)));
    const cms = createClient({ ...base, fetch });
    const all = await cms.all({ type: 'page' });
    expect(all.map((d) => (d as { id: number }).id)).toEqual([1, 2, 3]);
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it('passes depth through on list, byUid and byId URLs', async () => {
    const fetch = vi.fn().mockImplementation(async () => jsonResponse(page([], 1, 1)));
    const cms = createClient({ ...base, fetch });

    await cms.query({ type: 'page', depth: 2 });
    expect(fetch.mock.calls[0]![0]).toContain('depth=2');

    await cms.byUid('page', 'home', { depth: 3 });
    expect(fetch.mock.calls[1]![0]).toContain('depth=3');

    fetch.mockImplementation(async () => jsonResponse({ id: 1 }));
    await cms.byId(1, { depth: 2 });
    expect(fetch.mock.calls[2]![0]).toBe('https://cms.test/api/v1/demo/documents/1?depth=2');
  });

  it('passes a sort param through to the list URL', async () => {
    const fetch = vi.fn().mockResolvedValue(jsonResponse(page([], 1, 1)));
    const cms = createClient({ ...base, fetch });
    await cms.query({ type: 'page', sort: '-updated_at' });
    expect(fetch.mock.calls[0]![0]).toContain('sort=-updated_at');
  });

  it('retries retryable statuses then succeeds', async () => {
    const fetch = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse({ message: 'rate limited' }, 429))
      .mockResolvedValueOnce(jsonResponse({ message: 'boom' }, 503))
      .mockResolvedValueOnce(jsonResponse(page([{ id: 1 }], 1, 1)));
    const cms = createClient({ ...base, fetch, retry: { attempts: 3, backoffMs: 1 } });

    const res = await cms.query();
    expect(res.results).toHaveLength(1);
    expect(fetch).toHaveBeenCalledTimes(3);
  });

  it('does not retry a 4xx (other than 429)', async () => {
    const fetch = vi.fn().mockResolvedValue(jsonResponse({ message: 'bad' }, 400));
    const cms = createClient({ ...base, fetch, retry: 5 });
    await expect(cms.query()).rejects.toMatchObject({ status: 400 });
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it('gives up after the configured attempts and throws the last error', async () => {
    const fetch = vi.fn().mockImplementation(() => Promise.resolve(jsonResponse({ message: 'down' }, 500)));
    const cms = createClient({ ...base, fetch, retry: { attempts: 2, backoffMs: 1 } });
    await expect(cms.query()).rejects.toMatchObject({ status: 500 });
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it('throws MojimotoError with redacted url on non-2xx', async () => {
    const fetch = vi.fn().mockImplementation(() => Promise.resolve(jsonResponse({ message: 'nope' }, 403)));
    const cms = createClient({ ...base, fetch });
    await expect(cms.query()).rejects.toMatchObject({
      name: 'MojimotoError',
      status: 403,
      body: { message: 'nope' },
    });
    await expect(cms.query()).rejects.toBeInstanceOf(MojimotoError);
  });
});

describe('somebody editing the site', () => {
  const doc = { id: 1, uid: 'home', type: 'page', lang: 'en-gb', status: 'draft', published_at: null, updated_at: '', data: {} };

  it('asks for marked drafts as them', async () => {
    const fetch = vi.fn().mockResolvedValue(jsonResponse(page([doc], 1, 1)));
    const cms = createClient({ ...base, fetch, editToken: 'mjed_abc123' });

    await cms.byUid('page', 'home');

    const [url, init] = fetch.mock.calls[0]!;

    expect(url).toContain('ref=preview');
    expect(url).toContain('edit=1');
    expect(init).toMatchObject({ cache: 'no-store', headers: { Authorization: 'Bearer mjed_abc123' } });
  });

  it('gives everyone else what they always got', async () => {
    const fetch = vi.fn().mockImplementation(async () => jsonResponse(page([doc], 1, 1)));

    for (const editToken of [undefined, null, '', 'mjmt_a_write_token', 'mjed_not a token', () => undefined]) {
      await createClient({ ...base, fetch, editToken }).byUid('page', 'home');
    }

    for (const [url, init] of fetch.mock.calls) {
      expect(url).not.toContain('edit=1');
      expect(url).not.toContain('ref=preview');
      expect(init).toMatchObject({ headers: { Authorization: 'Bearer secret-token' } });
      expect(init).not.toHaveProperty('cache');
    }
  });

  it('falls back to the published site when their session has ended, and stops asking', async () => {
    const fetch = vi.fn().mockImplementation(async (url: string) =>
      url.includes('edit=1') ? jsonResponse({ message: 'No.' }, 401) : jsonResponse(page([doc], 1, 1)),
    );
    const cms = createClient({ ...base, fetch, editToken: 'mjed_ended' });

    expect(await cms.byUid('page', 'home')).toEqual(doc);
    expect(await cms.byUid('page', 'home')).toEqual(doc);

    const asked = fetch.mock.calls.filter(([url]) => String(url).includes('edit=1'));

    expect(asked).toHaveLength(1);
    expect(fetch).toHaveBeenCalledTimes(3);
  });

  it('goes on asking for drafts after one thing they may not read', async () => {
    const fetch = vi.fn().mockImplementation(async (url: string) =>
      url.includes('edit=1') ? jsonResponse({ message: 'No.' }, 403) : jsonResponse(page([doc], 1, 1)),
    );
    const cms = createClient({ ...base, fetch, editToken: 'mjrv_abc' });

    await cms.byUid('page', 'home');
    await cms.byUid('page', 'home');

    expect(fetch.mock.calls.filter(([url]) => String(url).includes('edit=1'))).toHaveLength(2);
  });

  it('falls back when Mojimoto cannot be reached for drafts, and asks again next time', async () => {
    const fetch = vi.fn().mockImplementation(async (url: string) => {
      if (url.includes('edit=1')) {
        throw new TypeError('Failed to fetch');
      }

      return jsonResponse(page([doc], 1, 1));
    });
    const cms = createClient({ ...base, fetch, editToken: 'mjed_abc123' });

    expect(await cms.byUid('page', 'home')).toEqual(doc);
    expect(await cms.byUid('page', 'home')).toEqual(doc);
    expect(fetch).toHaveBeenCalledTimes(4);
  });

  it('reads the token on every request when it is a function', async () => {
    const fetch = vi.fn().mockImplementation(async () => jsonResponse(page([doc], 1, 1)));
    let token: string | undefined;
    const cms = createClient({ ...base, fetch, editToken: () => token });

    await cms.byUid('page', 'home');
    token = 'mjed_later';
    await cms.byUid('page', 'home');

    expect(fetch.mock.calls[0]![0]).not.toContain('edit=1');
    expect(fetch.mock.calls[1]![0]).toContain('edit=1');
  });
});
