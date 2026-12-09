import { defineComponent, h, type PropType } from 'vue';
import type { MojiImageNode } from '@mojimoto/richtext';

/** A picture as the API delivers it: a `media` field, or an image in rich text. */
export interface MojiPicture {
  url: string | null;
  alt?: string | null;
  width?: number | null;
  height?: number | null;
  dimensions?: { width: number; height: number };
  /** Where this came from. Only there while somebody is editing. */
  _edit?: string;
}

export interface ImageTransform {
  width?: number;
  height?: number;
  quality?: number;
  format?: 'webp' | 'avif' | 'jpg' | 'png';
}

/**
 * The size to draw a picture at: the transform's, with a missing side worked
 * out from the picture's own shape, else the picture's own size.
 */
function sizeOf(picture: MojiPicture, transform?: ImageTransform): { width?: number; height?: number } {
  const width = picture.width ?? picture.dimensions?.width ?? undefined;
  const height = picture.height ?? picture.dimensions?.height ?? undefined;
  const ratio = width && height ? width / height : undefined;

  if (transform?.width && transform.height) {
    return { width: transform.width, height: transform.height };
  }

  if (transform?.width) {
    return { width: transform.width, height: ratio ? Math.round(transform.width / ratio) : undefined };
  }

  if (transform?.height) {
    return { width: ratio ? Math.round(transform.height * ratio) : undefined, height: transform.height };
  }

  return { width, height };
}

function applyTransform(url: string, transform?: ImageTransform): string {
  if (!transform) return url;
  try {
    const u = new URL(url);
    if (transform.width) u.searchParams.set('w', String(transform.width));
    if (transform.height) u.searchParams.set('h', String(transform.height));
    if (transform.quality) u.searchParams.set('q', String(transform.quality));
    if (transform.format) u.searchParams.set('fm', transform.format);
    return u.toString();
  } catch {
    return url;
  }
}

/** Renders a Mojimoto `media` field or rich-text image node as an `<img>`. */
export const MojiImage = defineComponent({
  name: 'MojiImage',
  props: {
    field: { type: [String, Object] as PropType<string | MojiPicture | MojiImageNode | null>, default: null },
    alt: { type: String, default: undefined },
    transform: { type: Object as PropType<ImageTransform>, default: undefined },
  },
  setup(props) {
    return () => {
      if (!props.field) return null;
      const picture: MojiPicture = typeof props.field === 'string' ? { url: props.field } : props.field;
      if (!picture.url) return null;

      const size = sizeOf(picture, props.transform);

      return h('img', {
        'data-moji': picture._edit,
        src: applyTransform(picture.url, props.transform),
        alt: props.alt ?? picture.alt ?? '',
        width: size.width,
        height: size.height,
      });
    };
  },
});
