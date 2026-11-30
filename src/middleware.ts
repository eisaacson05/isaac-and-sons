import { defineMiddleware } from 'astro:middleware';
import { env } from 'cloudflare:workers';
import { isAdminRequest } from './lib/access';

export const onRequest = defineMiddleware(async (context, next) => {
  const path = context.url.pathname;
  const isAdmin = path === '/admin' || path.startsWith('/admin/');

  if (isAdmin && !(await isAdminRequest(context.request))) {
    return new Response('Forbidden', { status: 403 });
  }

  const response = await next();
  // Only production pages may be indexed, and never the admin.
  if (isAdmin || env.ENVIRONMENT !== 'production') {
    response.headers.set('X-Robots-Tag', 'noindex');
  }
  return response;
});
