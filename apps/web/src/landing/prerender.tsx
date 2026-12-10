import { createI18n } from '@alacarte/i18n';
import { renderToString } from 'react-dom/server';
import { I18nextProvider } from 'react-i18next';
import { Landing, SignInLink } from './landing';
import type { MobileRelease } from './release';

/** Build-time render of the signed-out `/` (English: the default language, and what crawlers see). */
export function render(apk: MobileRelease | null) {
  const i18n = createI18n('en');
  const html = renderToString(
    <I18nextProvider i18n={i18n}>
      <Landing signIn={<SignInLink className="w-80 max-w-full" />} apk={apk} />
    </I18nextProvider>,
  );
  return {
    html,
    title: i18n.t('landing.metaTitle'),
    description: i18n.t('landing.metaDescription'),
  };
}
