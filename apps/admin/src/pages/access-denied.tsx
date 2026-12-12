import { Button } from '@alacarte/ui/components/button';
import { Card, CardContent } from '@alacarte/ui/components/card';
import { useNavigate } from '@tanstack/react-router';
import { Ban } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../lib/auth/auth-context';

export function AccessDeniedPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { signOut } = useAuth();

  return (
    <div className="flex min-h-screen items-center justify-center bg-background p-4">
      <Card className="w-full max-w-[460px]">
        <CardContent className="flex flex-col items-center gap-6 p-8 text-center">
          <div className="flex size-[72px] items-center justify-center rounded-[20px] bg-destructive/10 text-destructive">
            <Ban className="size-9" />
          </div>
          <div>
            <h1 className="mb-2 text-2xl">{t('admin.accessDenied')}</h1>
            <p className="text-sm text-muted-foreground">{t('admin.accessDeniedText')}</p>
          </div>
          <div className="flex w-full gap-3">
            <Button variant="outline" className="flex-1" onClick={() => signOut()}>
              {t('signOut')}
            </Button>
            <Button className="flex-1" onClick={() => navigate({ to: '/login' })}>
              {t('admin.backToSignIn')}
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
