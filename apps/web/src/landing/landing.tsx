import { type Language, languages } from '@alacarte/i18n';
import { buttonVariants } from '@alacarte/ui/components/button';
import { cn } from '@alacarte/ui/lib/utils';
import { Download, Lock, NotebookPen, Share2, Star } from 'lucide-react';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { type MobileRelease, RELEASES_URL } from './release';

// Each language names itself, whatever the current one.
const LANGUAGE_NAMES: Record<Language, string> = { en: 'English', fr: 'Français' };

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
      <span
        aria-hidden="true"
        className="grid size-9 place-items-center rounded-lg bg-primary text-xl text-primary-foreground"
      >
        à
      </span>
      À la carte
    </p>
  );
}

/** Decorative notebook page: the three promises (rate, note, share) in one picture. */
function NotebookPage({ animate }: { animate: boolean }) {
  const { t } = useTranslation();
  return (
    <figure
      aria-hidden="true"
      className="mx-auto w-full max-w-sm -rotate-1 rounded-xl border border-border bg-card p-6"
    >
      <svg
        aria-hidden="true"
        viewBox="0 0 240 140"
        className="mx-auto mb-4 h-36 w-full"
        fill="none"
        strokeWidth="2"
      >
        <ellipse cx="70" cy="95" rx="58" ry="24" className="fill-card stroke-primary" />
        <ellipse cx="70" cy="95" rx="40" ry="15" className="fill-secondary stroke-primary" />
        <circle cx="60" cy="93" r="4" className="fill-accent stroke-none" />
        <circle cx="76" cy="98" r="4" className="fill-accent stroke-none" />
        <circle cx="82" cy="89" r="3" className="fill-accent stroke-none" />
        <path
          d="M153 52h34c-1 18-8 28-17 30-9-2-16-12-17-30Z"
          className="fill-accent stroke-none"
        />
        <path
          d="M150 30h40c0 30-8 48-20 52-12-4-20-22-20-52ZM170 82v36"
          className="stroke-foreground"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <ellipse cx="170" cy="120" rx="18" ry="4" className="stroke-foreground" />
      </svg>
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
  onLanguage,
}: {
  /** The sign-in control: a plain link when pre-rendered, Google's button in the app. */
  signIn: ReactNode;
  /** Latest `mobile-v*` APK, or null: the button then opens the releases page. */
  apk: MobileRelease | null;
  /** The one load animation (the stars); off when this copy replaces an already animated pre-render. */
  animate?: boolean;
  /** Absent in the pre-render: the language buttons do nothing until the app takes over. */
  onLanguage?: (language: Language) => void;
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
            <div>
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
                className={buttonVariants({ variant: 'outline', size: 'lg' })}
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
          <fieldset className="flex gap-1">
            <legend className="sr-only">{t('landing.language')}</legend>
            {languages.map((language) => (
              <button
                key={language}
                type="button"
                lang={language}
                aria-pressed={i18n.language === language}
                onClick={() => onLanguage?.(language)}
                className={buttonVariants({
                  variant: i18n.language === language ? 'secondary' : 'ghost',
                  size: 'lg',
                })}
              >
                {LANGUAGE_NAMES[language]}
              </button>
            ))}
          </fieldset>
        </div>
      </footer>
    </div>
  );
}
