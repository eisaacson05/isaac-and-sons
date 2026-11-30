import { env } from 'cloudflare:workers';
import { createRemoteJWKSet, jwtVerify } from 'jose';

let jwks: ReturnType<typeof createRemoteJWKSet> | undefined;

/**
 * True if the request carries a valid Cloudflare Access JWT for this app.
 * Called by the middleware for every /admin page and API request, so the
 * admin stays closed even if Access itself is misconfigured.
 */
export async function isAdminRequest(request: Request): Promise<boolean> {
  // Local bypass. import.meta.env.DEV is only true under `astro dev`, so this
  // branch is removed from staging and production builds.
  if (import.meta.env.DEV && env.ADMIN_AUTH_BYPASS === 'true') return true;

  const team = env.ACCESS_TEAM_DOMAIN; // https://<team>.cloudflareaccess.com
  const audience = env.ACCESS_AUD;
  const token = request.headers.get('Cf-Access-Jwt-Assertion');
  if (!team || !audience || !token) return false;

  jwks ??= createRemoteJWKSet(new URL(`${team}/cdn-cgi/access/certs`));
  try {
    await jwtVerify(token, jwks, { issuer: team, audience });
    return true;
  } catch {
    return false;
  }
}
