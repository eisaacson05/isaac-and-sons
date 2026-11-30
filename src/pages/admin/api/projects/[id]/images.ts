// POST: upload one image as three pre-resized variants (fields v480, v960, v1920).
// The browser did the resizing; nothing it sent is trusted here.
import type { APIRoute } from 'astro';
import { addImage, getProject, listImages } from '../../../../../lib/db';
import {
  detectImageType,
  extensionFor,
  MAX_IMAGES_PER_PROJECT,
  validateVariant,
  VARIANT_WIDTHS,
} from '../../../../../lib/image-rules';
import { json } from '../../../../../lib/json';
import { newImageKey, putVariant, variantKey } from '../../../../../lib/storage';

export const POST: APIRoute = async ({ params, request }) => {
  const project = await getProject(Number(params.id));
  if (!project) return json({ error: 'Project not found.' }, 404);

  const existing = await listImages(project.id);
  if (existing.length >= MAX_IMAGES_PER_PROJECT) {
    return json({ error: `A project can have at most ${MAX_IMAGES_PER_PROJECT} images.` }, 400);
  }

  const form = await request.formData();
  const variants = [];
  for (const width of VARIANT_WIDTHS) {
    const file = form.get(`v${width}`);
    if (!(file instanceof File)) return json({ error: `Missing the ${width}px variant.` }, 400);
    const bytes = new Uint8Array(await file.arrayBuffer());
    const problem = validateVariant(bytes, width);
    if (problem) return json({ error: problem }, 400);
    variants.push({ width, bytes, type: detectImageType(bytes)! });
  }

  const type = variants[0].type;
  if (variants.some((variant) => variant.type !== type)) {
    return json({ error: 'The variants are not all the same format.' }, 400);
  }

  const ext = extensionFor(type);
  const key = await newImageKey(variants[variants.length - 1].bytes);
  await Promise.all(
    variants.map((variant) => putVariant(variantKey({ key, ext }, variant.width), variant.bytes, type)),
  );
  await addImage(project.id, key, ext);
  return json({ ok: true });
};
