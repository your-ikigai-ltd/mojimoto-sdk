import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MojimotoEdit } from './edit';

const scripts = () => [...document.head.querySelectorAll<HTMLScriptElement>('script')];

afterEach(() => {
  cleanup();
  document.head.innerHTML = '';
});

describe('<MojimotoEdit>', () => {
  it('adds the script once, from the same place as the content', () => {
    const { rerender } = render(<MojimotoEdit endpoint="https://cms.test/api/v1" project="demo" enter="/in" exit="/out" nonce="n0nce" />);

    rerender(<MojimotoEdit endpoint="https://cms.test/api/v1" project="demo" enter="/in" exit="/out" nonce="n0nce" />);

    expect(scripts()).toHaveLength(1);
    expect(scripts()[0]!.src).toBe('https://cms.test/edit.js');
    expect(scripts()[0]!.dataset).toMatchObject({ project: 'demo', enter: '/in', exit: '/out' });
    expect(scripts()[0]!.nonce).toBe('n0nce');
  });

  it('refreshes in place when it can', () => {
    const onRefresh = vi.fn();

    render(<MojimotoEdit endpoint="https://cms.test/api/v1" project="demo" onRefresh={onRefresh} />);

    const event = new CustomEvent('mojimoto:refresh', { cancelable: true });
    window.dispatchEvent(event);

    expect(onRefresh).toHaveBeenCalledOnce();
    expect(event.defaultPrevented).toBe(true);
  });

  it('leaves the page to be reloaded when it cannot', () => {
    render(<MojimotoEdit endpoint="https://cms.test/api/v1" project="demo" />);

    const event = new CustomEvent('mojimoto:refresh', { cancelable: true });
    window.dispatchEvent(event);

    expect(event.defaultPrevented).toBe(false);
  });
});
