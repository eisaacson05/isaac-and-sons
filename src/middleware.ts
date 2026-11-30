import { defineMiddleware } from 'astro:middleware';
import { env } from 'cloudflare:workers';
import { isAdminRequest } from './lib/access';
import { site } from './site.config';

export const onRequest = defineMiddleware(async (context, next) => {
  // www is only an alias: send it to the bare domain.
  if (context.url.hostname === `www.${site.domain}`) {
    return context.redirect(`${site.url}${context.url.pathname}${context.url.search}`, 301);
  }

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
