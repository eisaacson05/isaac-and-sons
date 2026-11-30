// POST { ids: number[] }: save the display order of a project's images.
import type { APIRoute } from 'astro';
import { reorderImages } from '../../../../../lib/db';
import { json } from '../../../../../lib/json';

export const POST: APIRoute = async ({ params, request }) => {
  const { ids } = await request.json<{ ids: unknown }>();
  if (!Array.isArray(ids) || !ids.every(Number.isInteger)) {
    return json({ error: 'ids must be a list of image ids.' }, 400);
  }
  await reorderImages(Number(params.id), ids);
  return json({ ok: true });
};
