import { describe, expect, it } from 'vitest';
import { editTokenFrom, hasEditMarks, isEditToken, isReviewToken, stripEditMarks } from './edit';

const MARK = '\u2064\u200B\u200C\u2060\u2063\u2064';

describe('editTokenFrom', () => {
  it('finds the token among other cookies', () => {
    expect(editTokenFrom('theme=dark; mojimoto_edit=mjed_abc; other=1')).toBe('mjed_abc');
    expect(editTokenFrom('mojimoto_edit=mjrv_review')).toBe('mjrv_review');
  });

  it('reads a request', () => {
    const request = { headers: new Headers({ cookie: 'mojimoto_edit=mjed_abc' }) } as Request;

    expect(editTokenFrom(request)).toBe('mjed_abc');
  });

  it('reads a Node or Express request', () => {
    expect(editTokenFrom({ headers: { cookie: 'theme=dark; mojimoto_edit=mjrv_abc' } })).toBe('mjrv_abc');
    expect(editTokenFrom({ headers: { cookie: ['theme=dark', 'mojimoto_edit=mjed_abc'] } })).toBe('mjed_abc');
    expect(editTokenFrom({ headers: {} })).toBeUndefined();
  });

  it('ignores anything that is not an editing token', () => {
    expect(editTokenFrom(null)).toBeUndefined();
    expect(editTokenFrom('')).toBeUndefined();
    expect(editTokenFrom('mojimoto_edit=')).toBeUndefined();
    expect(editTokenFrom('mojimoto_edit=mjmt_write_token')).toBeUndefined();
    expect(editTokenFrom('not_mojimoto_edit=mjed_abc')).toBeUndefined();
    expect(isEditToken(42)).toBe(false);
    expect(isReviewToken('mjrv_abc')).toBe(true);
    expect(isReviewToken('mjed_abc')).toBe(false);
  });
});

describe('isEditToken', () => {
  it('takes an editor sign-in or a sign-off link, and nothing else', () => {
    expect(isEditToken('mjed_abc123')).toBe(true);
    expect(isEditToken('mjrv_ABC_123')).toBe(true);
    expect(isEditToken('mjmt_read_token')).toBe(false);
    expect(isEditToken('mjed_')).toBe(false);
    expect(isEditToken('mjed_abc; other=1')).toBe(false);
    expect(isEditToken('xmjed_abc')).toBe(false);
    expect(isEditToken('mjed_abc\nmjed_def')).toBe(false);
    expect(isEditToken(undefined)).toBe(false);
  });
});

describe('edit marks', () => {
  it('come out of text without touching anything else', () => {
    expect(stripEditMarks(`Fresh bread${MARK}`)).toBe('Fresh bread');
    expect(stripEditMarks(`One${MARK} and two${MARK}`)).toBe('One and two');
    expect(stripEditMarks('Family: \u{1F468}\u200D\u{1F469}')).toBe('Family: \u{1F468}\u200D\u{1F469}');
  });

  it('are found however deep they are', () => {
    expect(hasEditMarks({ body: [{ text: `Hello${MARK}` }] })).toBe(true);
    expect(hasEditMarks({ picture: { url: 'a.jpg', alt: null }, count: 3 })).toBe(false);
    expect(hasEditMarks(undefined)).toBe(false);
  });
});
