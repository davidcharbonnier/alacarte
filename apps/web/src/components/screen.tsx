import { Button } from '@alacarte/ui/components/button';
import type { NavigateOptions } from '@tanstack/react-router';
import { ArrowLeft } from 'lucide-react';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { useBack } from '../lib/navigation';
import { UserMenu } from './user-menu';

function BackButton({ to, label }: { to: NavigateOptions; label?: string }) {
  const { t } = useTranslation();
  return (
    <Button variant="ghost" size="icon" aria-label={label ?? t('back')} onClick={useBack(to)}>
      <ArrowLeft />
    </Button>
  );
}

/** App bar plus the centered 600 px column (APP-03). `back` is the NAV-06 parent; `avatar` follows BAR-04/05. */
export function Screen({
  title,
  back,
  backLabel,
  actions,
  avatar = false,
  children,
}: {
  title: ReactNode;
  back?: NavigateOptions;
  backLabel?: string;
  /** Icon buttons between the title and the avatar. */
  actions?: ReactNode;
  avatar?: boolean;
  children?: ReactNode;
}) {
  return (
    <div className="flex min-h-full flex-col bg-background text-foreground">
      <header className="flex h-14 items-center gap-2 border-b bg-card px-4">
        {back && <BackButton to={back} label={backLabel} />}
        <h1 className="flex-1 truncate text-lg font-semibold">{title}</h1>
        {actions}
        {avatar && <UserMenu />}
      </header>
      <main className="mx-auto w-full max-w-[600px] flex-1 p-4">{children}</main>
    </div>
  );
}
