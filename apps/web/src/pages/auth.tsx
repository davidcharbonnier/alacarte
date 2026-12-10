import { Card, CardContent } from '@alacarte/ui/components/card';
import { LogoMark } from '@alacarte/ui/components/logo-mark';
import { ShieldCheck } from 'lucide-react';
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { SignIn } from '../components/sign-in';
import { takeAccountDeleted } from '../lib/account';
import { notify } from '../lib/toast';

export function AuthPage() {
  const { t } = useTranslation();

  useEffect(() => {
    if (takeAccountDeleted()) notify.success(t('accountDeleted')); // SET-08
  }, [t]);

  return (
    <div className="flex min-h-full items-center justify-center bg-background p-4">
      <Card className="w-full max-w-[420px]">
        <CardContent className="flex flex-col items-center gap-6 p-8 text-center">
          <LogoMark size={56} />
          <div>
            <h1 className="mb-1 text-3xl">{t('welcomeTitle')}</h1>
            <p className="text-sm text-muted-foreground">{t('welcomeSubtitle')}</p>
          </div>
          <SignIn />
          <div className="flex items-start gap-3 rounded-md bg-muted p-4 text-left">
            <ShieldCheck className="mt-0.5 size-5 shrink-0 text-primary" />
            <div>
              <p className="text-sm font-medium">{t('privacyFirst')}</p>
              <p className="text-sm text-muted-foreground">{t('privacyFirstDescription')}</p>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
