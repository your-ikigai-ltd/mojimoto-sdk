import { render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { MojimotoBlock, MojimotoDocument } from '@mojimoto/client';
import { SliceZone, type BlockComponents, type SliceComponents } from './SliceZone';

function doc(id: number, type: string, data: Record<string, unknown> = {}): MojimotoDocument {
  return { id, uid: `${type}-${id}`, type, lang: 'en-gb', status: 'published', published_at: null, updated_at: '', data };
}

const components: SliceComponents = {
  hero: ({ slice }) => <section data-testid="hero">{String(slice.data.heading ?? '')}</section>,
  block: ({ slice, index }) => <div data-testid="block">{`${slice.uid}#${index}`}</div>,
};

afterEach(() => {
  vi.restoreAllMocks();
});

describe('<SliceZone>', () => {
  it('renders each slice through its mapped component, in order', () => {
    const slices = [doc(1, 'hero', { heading: 'Welcome' }), doc(2, 'block'), doc(3, 'block')];
    const { container, getByTestId } = render(<SliceZone slices={slices} components={components} />);

    expect(getByTestId('hero').textContent).toBe('Welcome');
    expect(container.querySelectorAll('[data-testid="block"]')).toHaveLength(2);
    // Order + index are preserved.
    expect(container.textContent).toBe('Welcomeblock-2#1block-3#2');
  });

  it('returns null for empty, null, or undefined slices', () => {
    expect(render(<SliceZone slices={[]} components={components} />).container.innerHTML).toBe('');
    expect(render(<SliceZone slices={null} components={components} />).container.innerHTML).toBe('');
    expect(render(<SliceZone slices={undefined} components={components} />).container.innerHTML).toBe('');
  });

  it('skips unresolved reference stubs that carry no data', () => {
    const stub = { id: 9, type: 'hero', uid: 'hero-9' } as unknown as MojimotoDocument;
    const { container, getAllByTestId } = render(
      <SliceZone slices={[doc(1, 'hero', { heading: 'Real' }), stub]} components={components} />,
    );
    expect(getAllByTestId('hero')).toHaveLength(1);
    expect(container.textContent).toBe('Real');
  });

  it('warns and renders nothing for a slice type with no component (dev)', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const { container } = render(<SliceZone slices={[doc(1, 'unknown_type')]} components={components} />);

    expect(container.innerHTML).toBe('');
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('unknown_type'));
  });

  it('uses the fallback component for unmapped slice types', () => {
    const fallback: SliceComponents['x'] = ({ slice }) => <em data-testid="fallback">{slice.type}</em>;
    const { getByTestId } = render(
      <SliceZone slices={[doc(1, 'mystery')]} components={components} fallback={fallback} />,
    );
    expect(getByTestId('fallback').textContent).toBe('mystery');
  });

  it('threads context through to every slice component', () => {
    const ctxComponents: SliceComponents<{ theme: string }> = {
      hero: ({ context }) => <span data-testid="ctx">{context.theme}</span>,
    };
    const { getByTestId } = render(
      <SliceZone slices={[doc(1, 'hero')]} components={ctxComponents} context={{ theme: 'dark' }} />,
    );
    expect(getByTestId('ctx').textContent).toBe('dark');
  });
});

describe('<SliceZone> with blocks', () => {
  it('renders inline blocks from a blocks field', () => {
    const blocks: MojimotoBlock[] = [
      { id: 'a1', type: 'hero', data: { heading: 'Welcome' } },
      { id: 'b2', type: 'quote', data: { text: 'Lovely' } },
    ];

    const blockComponents: BlockComponents = {
      hero: ({ slice }) => <h1>{String(slice.data.heading)}</h1>,
      quote: ({ slice }) => <blockquote>{String(slice.data.text)}</blockquote>,
    };

    const { container } = render(<SliceZone slices={blocks} components={blockComponents} />);

    expect(container.innerHTML).toBe('<h1>Welcome</h1><blockquote>Lovely</blockquote>');
  });
});

describe('<SliceZone> while somebody is editing', () => {
  const MARK = '\u2064\u200B\u2064';
  const blockComponents: BlockComponents = {
    hero: ({ slice }) => <h1>{String(slice.data.heading)}</h1>,
    picture: () => <img alt="" />,
  };

  it('leaves the markup alone when the words say where they came from', () => {
    const blocks: MojimotoBlock[] = [
      { id: 'a1', type: 'hero', data: { heading: `Welcome${MARK}` }, _edit: '1:en-gb:sections.a1' },
    ];

    const { container } = render(<SliceZone slices={blocks} components={blockComponents} />);

    expect(container.innerHTML).toBe(`<h1>Welcome${MARK}</h1>`);
  });

  it('says where a section with no words came from', () => {
    const blocks: MojimotoBlock[] = [
      { id: 'b2', type: 'picture', data: { picture: { url: 'a.jpg' } }, _edit: '1:en-gb:sections.b2' },
    ];

    const { container } = render(<SliceZone slices={blocks} components={blockComponents} />);
    const wrapper = container.firstElementChild as HTMLElement;

    expect(wrapper.dataset.moji).toBe('1:en-gb:sections.b2');
    expect(wrapper.style.display).toBe('contents');
  });
});

describe('<SliceZone> put in another order', () => {
  it('moves a section rather than drawing it again', () => {
    const blockComponents: BlockComponents = { hero: ({ slice }) => <input defaultValue={String(slice.data.heading)} /> };
    const one: MojimotoBlock = { id: 'one', type: 'hero', data: { heading: 'One' } };
    const two: MojimotoBlock = { id: 'two', type: 'hero', data: { heading: 'Two' } };

    const { container, rerender } = render(<SliceZone slices={[one, two]} components={blockComponents} />);
    const first = container.querySelector('input')!;

    rerender(<SliceZone slices={[two, one]} components={blockComponents} />);

    expect(container.querySelectorAll('input')[1]).toBe(first);
  });

  it('keeps two copies of the same entry apart', () => {
    const warn = vi.spyOn(console, 'error').mockImplementation(() => {});

    render(<SliceZone slices={[doc(1, 'hero'), doc(1, 'hero')]} components={components} />);

    expect(warn).not.toHaveBeenCalled();
  });
});
