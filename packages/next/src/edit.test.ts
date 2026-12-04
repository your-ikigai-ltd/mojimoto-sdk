import { beforeEach, describe, expect, it, vi } from 'vitest';

const draft = { isEnabled: false, enable: vi.fn(), disable: vi.fn() };
const cookies = vi.fn();

vi.mock('next/headers', () => ({ draftMode: async () => draft, cookies }));

const { createDraftAwareClient, createMojimotoClient } = await import('./index');
const { createEditHandler } = await import('./preview');

const base = { endpoint: 'https://cms.test/api/v1', project: 'demo', token: 'read-token' };

const answer = () =>
  new Response(JSON.stringify({ results: [], page: 1, per_page: 1, total_results: 0, total_pages: 1, lang: 'en-gb', ref: 'published' }));

beforeEach(() => {
  vi.clearAllMocks();
  draft.isEnabled = false;
  cookies.mockResolvedValue({ get: () => undefined });
});

describe('createEditHandler', () => {
  const ask = (headers: Record<string, string>, fetch = vi.fn().mockResolvedValue(new Response('{}')), token?: string) => ({
    fetch,
    answer: createEditHandler({ endpoint: 'https://cms.test/api/v1/', project: 'demo', token, fetch })(
      new Request('https://site.test/api/mojimoto/edit', { method: 'POST', headers }),
    ),
  });

  it('turns drafts on once Mojimoto has vouched for the session', async () => {
    const { fetch, answer } = ask({ Authorization: 'Bearer mjed_abc' });

    expect((await answer).status).toBe(204);
    expect(fetch.mock.calls[0]![0]).toBe('https://cms.test/api/v1/demo/edit/session');
    expect(fetch.mock.calls[0]![1]).toMatchObject({ headers: { Authorization: 'Bearer mjed_abc' } });
    expect(draft.enable).toHaveBeenCalledOnce();
  });

  it('refuses a session Mojimoto does not know', async () => {
    const refused = vi.fn().mockResolvedValue(new Response('{}', { status: 401 }));

    expect((await ask({ Authorization: 'Bearer mjed_made_up' }, refused).answer).status).toBe(401);
    expect(draft.enable).not.toHaveBeenCalled();
  });

  describe('with a review link', () => {
    const review = { Authorization: 'Bearer mjrv_abc' };

    const mojimoto = (preview: string | null) =>
      vi.fn().mockImplementation(async (url: string) =>
        new Response('{}', { headers: url.includes('ref=preview') && preview ? { 'X-Mojimoto-Preview': preview } : {} }),
      );

    it('turns drafts on when the site itself cannot read them', async () => {
      const { fetch, answer } = ask(review, mojimoto('denied - token lacks the "preview" ability'), 'read-token');

      expect((await answer).status).toBe(204);
      expect(fetch.mock.calls[0]![0]).toBe('https://cms.test/api/v1/demo/review/session');
      expect(fetch.mock.calls[1]![1]).toMatchObject({ headers: { Authorization: 'Bearer read-token' } });
      expect(draft.enable).toHaveBeenCalledOnce();
    });

    it('leaves drafts off when the site itself can read all of them', async () => {
      vi.spyOn(console, 'warn').mockImplementation(() => {});

      expect((await ask(review, mojimoto(null), 'preview-token').answer).status).toBe(403);
      expect((await ask(review, mojimoto('denied')).answer).status).toBe(403);
      expect(draft.enable).not.toHaveBeenCalled();
    });
  });

  it('never passes on a token of another kind', async () => {
    const { fetch, answer } = ask({ Authorization: 'Bearer mjmt_write_token' });

    expect((await answer).status).toBe(401);
    expect(fetch).not.toHaveBeenCalled();
    expect(draft.enable).not.toHaveBeenCalled();
  });

  it('turns drafts off when somebody leaves', async () => {
    const { fetch, answer } = ask({});

    expect((await answer).status).toBe(204);
    expect(draft.disable).toHaveBeenCalledOnce();
    expect(fetch).not.toHaveBeenCalled();
  });
});

describe('createDraftAwareClient', () => {
  it('never asks for cookies outside Draft Mode, so pages stay static', async () => {
    const fetch = vi.fn().mockImplementation(async () => answer());
    const cms = await createDraftAwareClient({ ...base, fetch, revalidate: 60 });

    await cms.query();

    expect(cookies).not.toHaveBeenCalled();
    expect(fetch.mock.calls[0]![1]).toMatchObject({ next: { revalidate: 60 } });
  });

  it('asks as the person editing, without caching', async () => {
    draft.isEnabled = true;
    cookies.mockResolvedValue({ get: () => ({ name: 'mojimoto_edit', value: 'mjed_abc' }) });

    const fetch = vi.fn().mockImplementation(async () => answer());
    const cms = await createDraftAwareClient({ ...base, fetch, revalidate: 60, tags: ['cms'] });

    await cms.query();

    const [url, init] = fetch.mock.calls[0]!;

    expect(url).toContain('edit=1');
    expect(init).toMatchObject({ cache: 'no-store', headers: { Authorization: 'Bearer mjed_abc' } });
    expect(init).not.toHaveProperty('next');
  });

  it('shows the published site, never every draft, once a sign-in or a review link has run out', async () => {
    draft.isEnabled = true;
    cookies.mockResolvedValue({ get: () => ({ name: 'mojimoto_edit', value: 'mjrv_ended' }) });

    const fetch = vi.fn().mockImplementation(async (url: string) => (url.includes('edit=1') ? new Response('{}', { status: 401 }) : answer()));
    const cms = await createDraftAwareClient({ ...base, fetch });

    await cms.query();

    const [url, init] = fetch.mock.calls.at(-1)!;

    expect(url).not.toContain('ref=preview');
    expect(init).toMatchObject({ headers: { Authorization: 'Bearer read-token' } });
  });

  it('asks for drafts with its own token when nobody is editing', async () => {
    draft.isEnabled = true;

    const fetch = vi.fn().mockImplementation(async () => answer());
    const cms = await createDraftAwareClient({ ...base, fetch });

    await cms.query();

    expect(fetch.mock.calls[0]![0]).toContain('ref=preview');
    expect(fetch.mock.calls[0]![0]).not.toContain('edit=1');
    expect(fetch.mock.calls[0]![1]).toMatchObject({ next: { revalidate: 0 }, headers: { Authorization: 'Bearer read-token' } });
  });
});

describe('createMojimotoClient', () => {
  it('caches as it is told to', async () => {
    const fetch = vi.fn().mockImplementation(async () => answer());

    await createMojimotoClient({ ...base, fetch, revalidate: false, tags: ['cms'] }).query();

    expect(fetch.mock.calls[0]![1]).toMatchObject({ next: { revalidate: false, tags: ['cms'] } });
  });
});
