export type MobileRelease = { version: string; url: string };

type GithubRelease = {
  tag_name: string;
  draft: boolean;
  prerelease: boolean;
  assets: { name: string; browser_download_url: string }[];
};

export const REPO = 'davidcharbonnier/alacarte';
/** Where the button goes when no APK is known: the mobile releases. */
export const RELEASES_URL = `https://github.com/${REPO}/releases?q=mobile-v`;

/** Newest published `mobile-v*` release that already has its APK (the build attaches it after the release exists). */
export function pickMobileRelease(releases: GithubRelease[]): MobileRelease | null {
  for (const r of releases) {
    if (r.draft || r.prerelease || !r.tag_name.startsWith('mobile-v')) continue;
    const apk = r.assets.find((a) => a.name.endsWith('.apk'));
    // only ever link to GitHub: the response is untrusted input rendered into an href
    if (apk?.browser_download_url.startsWith(`https://github.com/${REPO}/releases/download/`)) {
      return { version: r.tag_name.slice('mobile-v'.length), url: apk.browser_download_url };
    }
  }
  return null;
}

/** Build-time lookup. Never throws: offline, rate limited or malformed → null, and the page links to the releases page. */
export async function fetchMobileRelease(
  token = process.env.GITHUB_TOKEN,
): Promise<MobileRelease | null> {
  try {
    const res = await fetch(`https://api.github.com/repos/${REPO}/releases?per_page=100`, {
      headers: {
        Accept: 'application/vnd.github+json',
        ...(token && { Authorization: `Bearer ${token}` }),
      },
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return pickMobileRelease((await res.json()) as GithubRelease[]);
  } catch (e) {
    console.warn(`landing: latest mobile release not found (${e}); linking to the releases page`);
    return null;
  }
}
