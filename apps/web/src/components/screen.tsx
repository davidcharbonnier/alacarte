import { PageHeader } from '@alacarte/ui/components/page-header';
import { cn } from '@alacarte/ui/lib/utils';
import type { NavigateOptions } from '@tanstack/react-router';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { useBack } from '../lib/navigation';

function BackHeader({
  to,
  label,
  ...props
}: { to: NavigateOptions; label?: string } & Omit<
  Parameters<typeof PageHeader>[0],
  'onBack' | 'backLabel'
>) {
  const { t } = useTranslation();
  return <PageHeader onBack={useBack(to)} backLabel={label ?? t('back')} {...props} />;
}

/**
 * Page title (`PageHeader`) and content column inside the app shell's `main` (APP-03: 600 px,
 * `wide` for catalogues). `back` is the NAV-06 parent; the user menu belongs to the shell.
 */
export function Screen({
  title,
  back,
  backLabel,
  actions,
  wide,
  children,
}: {
  title: ReactNode;
  back?: NavigateOptions;
  backLabel?: string;
  /** Icon buttons right of the title. */
  actions?: ReactNode;
  wide?: boolean;
  children?: ReactNode;
}) {
  return (
    <div className={cn('mx-auto flex w-full flex-col gap-4', wide ? 'max-w-5xl' : 'max-w-[600px]')}>
      {back ? (
        <BackHeader to={back} label={backLabel} title={title} actions={actions} />
      ) : (
        <PageHeader title={title} actions={actions} />
      )}
      {children}
    </div>
  );
}
