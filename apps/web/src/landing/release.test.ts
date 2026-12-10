import { afterEach, describe, expect, it, vi } from 'vitest';
import { fetchMobileRelease, pickMobileRelease, RELEASES_URL } from './release';

const dl = (name: string) =>
  `https://github.com/davidcharbonnier/alacarte/releases/download/x/${name}`;
const release = (tag_name: string, over = {}) => ({
  tag_name,
  draft: false,
  prerelease: false,
  assets: [{ name: 'a.apk', browser_download_url: dl('a.apk') }],
  ...over,
});

describe('pickMobileRelease', () => {
  it('takes the newest mobile release that has an APK', () => {
    const picked = pickMobileRelease([
      release('web-v1.0.0'),
      release('mobile-v3.1.0', { assets: [] }), // APK not attached yet
      release('mobile-v3.0.0'),
    ]);
    expect(picked).toEqual({ version: '3.0.0', url: dl('a.apk') });
  });

  it('skips drafts and prereleases, and APK links that are not from the repo releases', () => {
    const evil = [{ name: 'a.apk', browser_download_url: 'https://evil.test/a.apk' }];
    expect(
      pickMobileRelease([
        release('mobile-v4.0.0', { draft: true }),
        release('mobile-v3.9.0', { prerelease: true }),
        release('mobile-v3.8.0', { assets: evil }),
      ]),
    ).toBeNull();
  });
});

describe('fetchMobileRelease', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('returns null instead of throwing when GitHub is unreachable or answers an error', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')));
    expect(await fetchMobileRelease()).toBeNull();
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('{}', { status: 403 })));
    expect(await fetchMobileRelease()).toBeNull();
    expect(RELEASES_URL).toContain('mobile-v');
  });
});
