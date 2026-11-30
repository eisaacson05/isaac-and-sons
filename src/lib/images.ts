import { VARIANT_WIDTHS } from './image-rules';

type ImageRef = { key: string; ext: string };

/** Public URL of one size variant, served by src/pages/images/[file].ts. */
export function imageUrl(image: ImageRef, width: (typeof VARIANT_WIDTHS)[number]): string {
  return `/images/${image.key}-${width}.${image.ext}`;
}

export function imageSrcset(image: ImageRef): string {
  return VARIANT_WIDTHS.map((width) => `${imageUrl(image, width)} ${width}w`).join(', ');
}

/** Alt text, falling back to "Project title, image 3 of 7". */
export function imageAlt(alt: string, projectTitle: string, number: number, total: number): string {
  return alt || `${projectTitle}, image ${number} of ${total}`;
}
