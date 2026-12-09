import { type ImgHTMLAttributes } from 'react';
import type { MojiImageNode } from '@mojimoto/richtext';

export interface ImageTransform {
  /** Target width in pixels. */
  width?: number;
  /** Target height in pixels. */
  height?: number;
  /** Output quality 1–100. */
  quality?: number;
  /** Output format. */
  format?: 'webp' | 'avif' | 'jpg' | 'png';
}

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

export interface MojiImageProps extends Omit<ImgHTMLAttributes<HTMLImageElement>, 'src' | 'alt' | 'width' | 'height'> {
  /** A `media` field, a plain address, or a rich-text image node. */
  field: string | MojiPicture | MojiImageNode | null | undefined;
  /** Alt text. Falls back to a node's `alt`, then `''`. */
  alt?: string;
  /** Optional transform params appended to the URL as query string. */
  transform?: ImageTransform;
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

/**
 * Renders a Mojimoto `media` field or rich-text image node as an `<img>`.
 *
 * ```tsx
 * <MojiImage field={doc.data.background_image} alt="Hero" transform={{ width: 1280 }} />
 * ```
 */
export function MojiImage({ field, alt, transform, ...rest }: MojiImageProps) {
  if (!field) return null;

  const picture: MojiPicture = typeof field === 'string' ? { url: field } : field;
  if (!picture.url) return null;

  const resolvedAlt = alt ?? picture.alt ?? '';
  const size = sizeOf(picture, transform);

  return (
    <img
      data-moji={picture._edit}
      {...rest}
      src={applyTransform(picture.url, transform)}
      alt={resolvedAlt}
      width={size.width}
      height={size.height}
    />
  );
}
