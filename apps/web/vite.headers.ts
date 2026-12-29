import { createHash } from 'node:crypto';

const sha256 = (s: string) => `'sha256-${createHash('sha256').update(s).digest('base64')}'`;

/**
 * Cloudflare Pages `_headers` for the built app. Generated because both the API origin and the hash
 * of index.html's inline script depend on the build.
 */
export function headersFile(html: string, apiUrl: string | undefined): string {
  const inline = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => sha256(m[1] ?? ''));
  // Google Identity Services: https://developers.google.com/identity/gsi/web/guides/get-google-api-clientid
  const gsi = 'https://accounts.google.com/gsi/';
  const csp: Record<string, string[]> = {
    'default-src': ["'self'"],
    'script-src': ["'self'", `${gsi}client`, ...inline],
    // Radix, sonner and React `style` props need inline styles
    'style-src': ["'self'", "'unsafe-inline'", `${gsi}style`],
    // item pictures (storage bucket), Google avatars, the picked-file preview
    'img-src': ["'self'", 'data:', 'blob:', 'https:'],
    'connect-src': [
      "'self'",
      ...(apiUrl ? [new URL(apiUrl).origin] : []),
      'https://api.github.com', // latest APK (src/landing/release.ts)
      gsi,
    ],
    'frame-src': [gsi],
    'object-src': ["'none'"],
    'base-uri': ["'self'"],
    'form-action': ["'self'"],
    'frame-ancestors': ["'none'"],
  };
  const policy = Object.entries(csp)
    .map(([directive, sources]) => `${directive} ${sources.join(' ')}`)
    .join('; ');
  return `/*
  Content-Security-Policy: ${policy}
  Cross-Origin-Opener-Policy: same-origin-allow-popups
  Referrer-Policy: strict-origin-when-cross-origin
  X-Content-Type-Options: nosniff
`;
}
