import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { MojiImage } from './MojiImage';

const image = (field: Parameters<typeof MojiImage>[0]['field'], alt?: string) =>
  render(<MojiImage field={field} alt={alt} />).container.querySelector('img');

describe('<MojiImage>', () => {
  it('renders a media field, a plain address and a rich-text image', () => {
    expect(image({ url: 'https://cms.test/a.jpg', alt: 'A loaf' })).toMatchObject({ src: 'https://cms.test/a.jpg', alt: 'A loaf' });
    expect(image('https://cms.test/b.jpg')).toMatchObject({ src: 'https://cms.test/b.jpg', alt: '' });
    expect(image({ type: 'image', url: 'https://cms.test/c.jpg', dimensions: { width: 10, height: 5 } })?.width).toBe(10);
  });

  it('draws a media field at its own size, or the transform\'s with the same shape', () => {
    const media = { id: 3, url: 'https://cms.test/a.jpg', alt: null, width: 2000, height: 1000, content_type: 'image/jpeg', fit: 'cover' as const };

    const own = render(<MojiImage field={media} />).container.querySelector('img');
    const scaled = render(<MojiImage field={media} transform={{ width: 600 }} />).container.querySelector('img');
    const both = render(<MojiImage field={media} transform={{ width: 600, height: 600 }} />).container.querySelector('img');
    const unknown = render(<MojiImage field={{ ...media, width: null, height: null }} />).container.querySelector('img');

    expect([own?.getAttribute('width'), own?.getAttribute('height')]).toEqual(['2000', '1000']);
    expect([scaled?.getAttribute('width'), scaled?.getAttribute('height')]).toEqual(['600', '300']);
    expect([both?.getAttribute('width'), both?.getAttribute('height')]).toEqual(['600', '600']);
    expect([unknown?.hasAttribute('width'), unknown?.hasAttribute('height')]).toEqual([false, false]);
  });

  it('renders nothing without an address', () => {
    expect(image(null)).toBeNull();
    expect(image({ url: null })).toBeNull();
  });

  it('says where a picture came from only while somebody is editing', () => {
    expect(image({ url: 'https://cms.test/a.jpg' })?.hasAttribute('data-moji')).toBe(false);
    expect(image({ url: 'https://cms.test/a.jpg', _edit: '1:en-gb:picture' })?.dataset.moji).toBe('1:en-gb:picture');
  });
});
