import { type Language, languages } from '@alacarte/i18n';
import { buttonVariants } from '@alacarte/ui/components/button';
import { Illustration } from '@alacarte/ui/components/illustration';
import { LogoMark } from '@alacarte/ui/components/logo-mark';
import { cn } from '@alacarte/ui/lib/utils';
import { Download, Lock, NotebookPen, Share2, Star } from 'lucide-react';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { type MobileRelease, RELEASES_URL } from './release';

// Each language names itself, whatever the current one, and has its own pre-rendered page.
const LANGUAGE_PAGES: Record<Language, { name: string; href: string }> = {
  en: { name: 'English', href: '/' },
  fr: { name: 'Français', href: '/fr' },
};

/** The hero button without JavaScript: `/auth` holds the Google button. The page swaps in the real one once Google's script has loaded. */
export function SignInLink({ className }: { className?: string }) {
  const { t } = useTranslation();
  return (
    <a href="/auth" className={buttonVariants({ size: 'lg', className })}>
      {t('continueWithGoogle')}
    </a>
  );
}

function Wordmark() {
  return (
    <p className="flex items-center gap-3 font-serif text-2xl font-semibold">
      <LogoMark size={36} />À la carte
    </p>
  );
}

/** Decorative notebook page: the three promises (rate, note, share) in one picture. */
function NotebookPage({ animate }: { animate: boolean }) {
  const { t } = useTranslation();
  return (
    <figure
      aria-hidden="true"
      className="mx-auto w-full min-w-0 max-w-sm -rotate-1 rounded-xl border border-border bg-card p-6"
    >
      <div className="mb-4 flex items-end justify-center">
        <Illustration name="plate" size={188} className="min-w-0 shrink" />
        <Illustration name="glass" size={140} className="min-w-0 shrink" />
      </div>
      <div className="mb-3 flex gap-1 text-personal">
        {[0, 1, 2, 3, 4].map((i) => (
          <Star
            key={i}
            className={cn('size-6', i < 4 && 'fill-current', animate && 'landing-star')}
            style={{ animationDelay: `${300 + i * 140}ms` }}
          />
        ))}
      </div>
      <p className="bg-[linear-gradient(transparent_calc(1.75rem-1px),var(--border)_calc(1.75rem-1px))] bg-[length:100%_1.75rem] font-serif text-lg italic leading-7">
        {t('landing.sampleNote')}
      </p>
      <p className="mt-4 inline-flex items-center gap-2 rounded-full bg-accent-soft px-3 py-1 text-sm font-medium text-accent-soft-foreground">
        <Share2 className="size-4" />
        {t('landing.sampleShared')}
      </p>
    </figure>
  );
}

const VALUES = [
  { icon: Star, key: 'rate' },
  { icon: NotebookPen, key: 'notes' },
  { icon: Share2, key: 'share' },
] as const;

const STEPS = ['step1', 'step2', 'step3'] as const;

const wrap = 'mx-auto w-full max-w-6xl px-4 sm:px-6 lg:px-8';

export function Landing({
  signIn,
  apk,
  animate = true,
}: {
  /** The sign-in control: a plain link when pre-rendered, Google's button in the app. */
  signIn: ReactNode;
  /** Latest `mobile-v*` APK, or null: the button then opens the releases page. */
  apk: MobileRelease | null;
  /** The one load animation (the stars); off when this copy replaces an already animated pre-render. */
  animate?: boolean;
}) {
  const { t, i18n } = useTranslation();
  return (
    <div className="min-h-full bg-background text-foreground">
      <header className={`${wrap} py-6`}>
        <Wordmark />
      </header>
      <main>
        <section className="paper">
          <div
            className={`${wrap} grid items-center gap-12 py-12 lg:grid-cols-[1.1fr_0.9fr] lg:py-20`}
          >
            <div className="min-w-0">
              <h1 className="max-w-2xl text-balance text-4xl font-semibold leading-[1.08] tracking-tight sm:text-5xl lg:text-6xl">
                {t('landing.heroTitle')}
              </h1>
              <p className="mt-6 max-w-xl text-lg text-muted-foreground">{t('landing.heroText')}</p>
              <div className="mt-8 flex min-h-11 flex-col items-start gap-3">{signIn}</div>
              <p className="mt-3 text-sm text-muted-foreground">{t('landing.heroHint')}</p>
              <a
                href="#app"
                className="mt-4 inline-flex min-h-11 items-center rounded-sm text-sm font-medium text-primary underline underline-offset-4 outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                {t('landing.getApp')}
              </a>
            </div>
            <NotebookPage animate={animate} />
          </div>
        </section>

        <section className={`${wrap} py-12 lg:py-20`}>
          <h2 className="sr-only">{t('landing.valuesTitle')}</h2>
          <ul className="grid gap-10 md:grid-cols-3">
            {VALUES.map(({ icon: Icon, key }) => (
              <li key={key} className="border-t-2 border-primary pt-6">
                <Icon aria-hidden="true" className="size-6 text-primary" />
                <h3 className="mt-4 text-xl font-semibold">{t(`landing.${key}Title`)}</h3>
                <p className="mt-2 text-muted-foreground">{t(`landing.${key}Text`)}</p>
              </li>
            ))}
          </ul>
        </section>

        <section className="bg-secondary text-secondary-foreground">
          <div
            className={`${wrap} grid items-center gap-6 py-14 lg:grid-cols-[auto_1fr] lg:gap-16 lg:py-20`}
          >
            <h2 className="flex items-center gap-4 text-4xl font-semibold tracking-tight sm:text-5xl">
              <Lock aria-hidden="true" className="size-9 shrink-0" />
              {t('landing.privacyTitle')}
            </h2>
            <p className="max-w-xl text-lg">{t('landing.privacyText')}</p>
          </div>
        </section>

        <section className={`${wrap} py-12 lg:py-20`}>
          <h2 className="text-3xl font-semibold tracking-tight">{t('landing.howTitle')}</h2>
          <ol className="mt-8 grid gap-8 md:grid-cols-3">
            {STEPS.map((key, i) => (
              <li key={key} className="flex gap-4">
                <span aria-hidden="true" className="font-serif text-5xl leading-none text-accent">
                  {i + 1}
                </span>
                <div>
                  <h3 className="text-xl font-semibold">{t(`landing.${key}Title`)}</h3>
                  <p className="mt-2 text-muted-foreground">{t(`landing.${key}Text`)}</p>
                </div>
              </li>
            ))}
          </ol>
        </section>

        <section id="app" className={`${wrap} scroll-mt-6 pb-16 lg:pb-24`}>
          <div className="flex flex-col gap-6 rounded-xl border border-border bg-card p-6 sm:p-8 md:flex-row md:items-center md:justify-between">
            <div className="max-w-xl">
              <h2 className="text-3xl font-semibold tracking-tight">{t('landing.appTitle')}</h2>
              <p className="mt-3 text-muted-foreground">{t('landing.appText')}</p>
            </div>
            <div className="flex shrink-0 flex-col items-start gap-2">
              <a
                href={apk?.url ?? RELEASES_URL}
                // wraps: the French label does not fit one line at 320 px
                className={cn(
                  buttonVariants({ variant: 'outline', size: 'lg' }),
                  'h-auto min-h-11 max-w-full whitespace-normal py-2 text-center',
                )}
              >
                <Download aria-hidden="true" />
                {t('landing.appButton')}
              </a>
              <p className="text-sm text-muted-foreground">
                {apk ? t('landing.appVersion', { version: apk.version }) : t('landing.appReleases')}
              </p>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-border">
        <div
          className={`${wrap} flex flex-col gap-6 py-8 sm:flex-row sm:items-start sm:justify-between`}
        >
          <div>
            <Wordmark />
            <details className="mt-4">
              <summary className="flex min-h-11 w-fit cursor-pointer items-center rounded-sm text-sm font-medium underline underline-offset-4 outline-none focus-visible:ring-2 focus-visible:ring-ring">
                {t('privacyPolicy')}
              </summary>
              <p className="mt-2 max-w-prose text-sm text-muted-foreground">
                {t('privacyPolicyContent')}
              </p>
            </details>
          </div>
          {/* Full page loads; index.html's head script saves the clicked `data-language`. */}
          <nav aria-label={t('landing.language')} className="flex gap-1">
            {languages.map((language) => (
              <a
                key={language}
                href={LANGUAGE_PAGES[language].href}
                lang={language}
                hrefLang={language}
                data-language={language}
                aria-current={i18n.language === language ? 'page' : undefined}
                className={buttonVariants({
                  variant: i18n.language === language ? 'secondary' : 'ghost',
                  size: 'lg',
                })}
              >
                {LANGUAGE_PAGES[language].name}
              </a>
            ))}
          </nav>
        </div>
      </footer>
    </div>
  );
}
