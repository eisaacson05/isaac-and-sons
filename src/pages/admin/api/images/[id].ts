// PATCH { alt?: string, cover?: true }: update one image.
// DELETE: remove the image row and its files in R2.
import type { APIRoute } from 'astro';
import { deleteImage, getImage, setCover, setImageAlt } from '../../../../lib/db';
import { json } from '../../../../lib/json';
import { deleteImageFiles } from '../../../../lib/storage';

export const PATCH: APIRoute = async ({ params, request }) => {
  const image = await getImage(Number(params.id));
  if (!image) return json({ error: 'Image not found.' }, 404);

  const body = await request.json<{ alt?: unknown; cover?: unknown }>();
  if (typeof body.alt === 'string') await setImageAlt(image.id, body.alt.trim().slice(0, 300));
  if (body.cover === true) await setCover(image);
  return json({ ok: true });
};

export const DELETE: APIRoute = async ({ params }) => {
  const image = await getImage(Number(params.id));
  if (!image) return json({ error: 'Image not found.' }, 404);

  await deleteImageFiles([image]);
  await deleteImage(image);
  return json({ ok: true });
};
