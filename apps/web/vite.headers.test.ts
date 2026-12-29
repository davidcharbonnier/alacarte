import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { headersFile } from './vite.headers';

const html = readFileSync(new URL('./index.html', import.meta.url), 'utf8');
const script = html.match(/<script>([\s\S]*?)<\/script>/)?.[1] ?? '';

describe('_headers', () => {
  it('allows the inline pre-paint script by hash, the API, GitHub and Google sign-in', () => {
    const file = headersFile(html, 'https://api.example.test/v1');
    const hash = createHash('sha256').update(script).digest('base64');
    expect(script).toContain('jwt_token');
    expect(file).toContain(
      `script-src 'self' https://accounts.google.com/gsi/client 'sha256-${hash}';`,
    );
    expect(file).toContain(
      "connect-src 'self' https://api.example.test https://api.github.com https://accounts.google.com/gsi/;",
    );
    expect(file).toContain('Cross-Origin-Opener-Policy: same-origin-allow-popups');
    // Pages rejects header lines over 2000 characters
    expect(Math.max(...file.split('\n').map((line) => line.length))).toBeLessThan(2000);
  });

  it('builds without an API URL', () => {
    expect(headersFile(html, undefined)).toContain("connect-src 'self' https://api.github.com");
  });
});
