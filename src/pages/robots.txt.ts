import type { APIRoute } from 'astro';
import { env } from 'cloudflare:workers';
import { site } from '../site.config';

export const GET: APIRoute = () => {
  const body =
    env.ENVIRONMENT === 'production'
      ? `User-agent: *\nDisallow: /admin\n\nSitemap: ${site.url}/sitemap.xml\n`
      : `User-agent: *\nDisallow: /\n`;
  return new Response(body, { headers: { 'Content-Type': 'text/plain' } });
};
