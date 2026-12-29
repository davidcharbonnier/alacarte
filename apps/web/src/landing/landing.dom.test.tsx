// @vitest-environment jsdom
import '../test/dom';
import { createI18n } from '@alacarte/i18n';
import { render, screen } from '@testing-library/react';
import { I18nextProvider } from 'react-i18next';
import { describe, expect, it } from 'vitest';
import { Landing, SignInLink } from './landing';

describe('landing language switch', () => {
  it('links to both pages and marks the current one', () => {
    render(
      <I18nextProvider i18n={createI18n('en')}>
        <Landing signIn={<SignInLink />} apk={null} />
      </I18nextProvider>,
    );
    const english = screen.getByRole('link', { name: 'English' });
    const french = screen.getByRole('link', { name: 'Français' });
    expect(english).toHaveAttribute('href', '/');
    expect(english).toHaveAttribute('aria-current', 'page');
    expect(french).toHaveAttribute('href', '/fr');
    expect(french).toHaveAttribute('data-language', 'fr');
    expect(french).not.toHaveAttribute('aria-current');
  });
});
