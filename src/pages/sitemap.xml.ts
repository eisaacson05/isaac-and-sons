import type { APIRoute } from 'astro';
import { listPublishedProjects } from '../lib/db';
import { site } from '../site.config';

export const GET: APIRoute = async () => {
  const projects = await listPublishedProjects();
  const paths = [
    '/',
    '/portfolio',
    '/about',
    '/contact',
    ...projects.map((project) => `/portfolio/${project.slug}`),
  ];
  const urls = paths.map((path) => `  <url><loc>${site.url}${path}</loc></url>`).join('\n');
  const body = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls}
</urlset>
`;
  return new Response(body, { headers: { 'Content-Type': 'application/xml' } });
};
