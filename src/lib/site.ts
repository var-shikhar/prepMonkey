// The public address of the site: every absolute URL that search engines, AI
// crawlers and shared links see is built from it (canonical links, the sitemap,
// robots.txt, structured data, llms.txt, certificate verify links, share cards).
//
// SITE_URL wins when set. Otherwise, on Vercel, the project's production domain
// (VERCEL_PROJECT_PRODUCTION_URL, which Vercel sets on every deployment) is used,
// so canonical links never point at a protected *.vercel.app address. Sign-in
// keeps using BETTER_AUTH_URL, the address the app is actually served from.

export const DEFAULT_SITE_URL = 'https://prepmonkey.in';
export const SITE_NAME = 'PrepMonkey';

/** The site's origin, or an absolute URL for `path` on it. Accepts SITE_URL with or without a scheme. */
export function siteUrl(path = ''): string {
  const raw = process.env.SITE_URL?.trim() || process.env.VERCEL_PROJECT_PRODUCTION_URL?.trim() || DEFAULT_SITE_URL;
  const origin = (/^https?:\/\//i.test(raw) ? raw : `https://${raw}`).replace(/\/+$/, '');
  if (!path) return origin;
  return `${origin}${path.startsWith('/') ? path : `/${path}`}`;
}
