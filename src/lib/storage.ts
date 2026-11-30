// Project image files in R2.
import { env } from 'cloudflare:workers';
import { VARIANT_WIDTHS } from './image-rules';

type ImageRef = { key: string; ext: string };

const hex = (bytes: Uint8Array) => [...bytes].map((byte) => byte.toString(16).padStart(2, '0')).join('');

/**
 * A new key for an uploaded image: 128 random bits so it cannot be guessed,
 * plus a hash of the content so a key always means the same bytes.
 */
export async function newImageKey(content: Uint8Array<ArrayBuffer>): Promise<string> {
  const random = crypto.getRandomValues(new Uint8Array(16));
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', content));
  return `${hex(random)}-${hex(hash).slice(0, 16)}`;
}

export const variantKey = (image: ImageRef, width: number) => `${image.key}-${width}.${image.ext}`;

export async function putVariant(key: string, bytes: Uint8Array, contentType: string): Promise<void> {
  await env.BUCKET.put(key, bytes, { httpMetadata: { contentType } });
}

/** Deletes every size variant of the given images. */
export async function deleteImageFiles(images: ImageRef[]): Promise<void> {
  const keys = images.flatMap((image) => VARIANT_WIDTHS.map((width) => variantKey(image, width)));
  if (keys.length > 0) await env.BUCKET.delete(keys);
}
