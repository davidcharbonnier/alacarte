// @vitest-environment jsdom
import '../test/dom';
import { createI18n } from '@alacarte/i18n';
import { render, screen, waitFor } from '@testing-library/react';
import { I18nextProvider } from 'react-i18next';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { RELEASES_URL } from '../landing/release';
import { LandingPage } from './landing';

vi.mock('../components/sign-in', () => ({ SignIn: () => null }));

const url = 'https://github.com/davidcharbonnier/alacarte/releases/download/mobile-v9.0.0/a.apk';
const view = () =>
  render(
    <I18nextProvider i18n={createI18n('en')}>
      <LandingPage />
    </I18nextProvider>,
  );
const apkLink = () => screen.getByRole('link', { name: 'Download the Android app' });

describe('landing APK link', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('follows the latest mobile release at runtime', async () => {
    const releases = [
      {
        tag_name: 'mobile-v9.0.0',
        draft: false,
        prerelease: false,
        assets: [{ name: 'a.apk', browser_download_url: url }],
      },
    ];
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json(releases)));
    view();
    await waitFor(() => expect(apkLink()).toHaveAttribute('href', url));
    expect(screen.getByText('Version 9.0.0')).toBeInTheDocument();
  });

  it('keeps the build-time link when the lookup fails', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')));
    view();
    await waitFor(() => expect(warn).toHaveBeenCalled());
    expect(apkLink()).toHaveAttribute('href', RELEASES_URL);
  });
});
