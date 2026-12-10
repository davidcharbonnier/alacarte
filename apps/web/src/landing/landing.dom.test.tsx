// @vitest-environment jsdom
import '../test/dom';
import { createI18n } from '@alacarte/i18n';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { I18nextProvider } from 'react-i18next';
import { describe, expect, it, vi } from 'vitest';
import { Landing, SignInLink } from './landing';

describe('landing language switch', () => {
  it('marks the current language and reports the clicked one', async () => {
    const onLanguage = vi.fn();
    render(
      <I18nextProvider i18n={createI18n('en')}>
        <Landing signIn={<SignInLink />} apk={null} onLanguage={onLanguage} />
      </I18nextProvider>,
    );
    expect(screen.getByRole('button', { name: 'English' })).toHaveAttribute('aria-pressed', 'true');
    await userEvent.click(screen.getByRole('button', { name: 'Français' }));
    expect(onLanguage).toHaveBeenCalledWith('fr');
  });
});
