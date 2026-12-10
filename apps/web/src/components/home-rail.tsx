import { privacySummary } from '@alacarte/domain';
import { Button } from '@alacarte/ui/components/button';
import { Card } from '@alacarte/ui/components/card';
import { Link } from '@tanstack/react-router';
import { ChevronRight, ShieldCheck, Star } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { $api } from '../lib/api';
import { useViewerRatings } from '../lib/ratings';

/** Home's right column from 1280 px (stacked under the main column below): privacy summary and the rate shortcut. */
export function HomeRail() {
  const { t } = useTranslation();
  const { data: user } = $api.useQuery('get', '/api/user/me');
  const summary = privacySummary(useViewerRatings().data ?? [], user?.ID ?? 0);
  return (
    <div className="flex flex-col gap-3">
      <Link
        to="/privacy"
        className="block rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <Card className="flex items-center gap-4 p-4 transition-colors hover:bg-secondary">
          <ShieldCheck className="size-6 shrink-0 text-primary" aria-hidden />
          <div className="min-w-0 flex-1">
            <p className="font-semibold">{t('yourSharingActivity')}</p>
            <p className="text-sm text-muted-foreground">
              {t('sharedRatingsCount', { count: summary.sharedRatings })}
            </p>
            <p className="text-sm text-muted-foreground">
              {t('recipientsCount', { count: summary.recipients })}
            </p>
          </div>
          <ChevronRight className="size-5 text-muted-foreground" aria-hidden />
        </Card>
      </Link>
      <Button asChild variant="secondary">
        <Link to="/browse">
          <Star aria-hidden />
          {t('rateSomethingNew')}
        </Link>
      </Button>
    </div>
  );
}
