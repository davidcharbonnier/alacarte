import { Button } from '@alacarte/ui/components/button';
import { Card } from '@alacarte/ui/components/card';
import { useQueries } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { ChevronRight, CircleAlert, Loader2, Lock, RefreshCw } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Screen } from '../components/screen';
import { $api } from '../lib/api';
import { accentColor, resolveIcon } from '../lib/icons';

// D-20: the five known types use the i18n names everywhere; any other schema shows its `display_name`.
const TYPE_NAME_KEY: Record<string, string> = {
  cheese: 'cheese',
  gin: 'gin',
  wine: 'wine',
  coffee: 'coffee',
  'chili-sauce': 'chiliSauce',
};

export function typeName(name: string, displayName: string, t: (key: string) => string) {
  const key = TYPE_NAME_KEY[name];
  return key ? t(key) : displayName;
}

export interface HubType {
  name: string;
  displayName: string;
  icon: string;
  color: string;
  total: number;
  rated: number;
}

/** HOME-02 card: schema icon and colour, type name (D-20), both counts, chevron; tap opens the type list. */
export function TypeCard({ type }: { type: HubType }) {
  const { t } = useTranslation();
  const Icon = resolveIcon(type.icon);
  const color = accentColor(type.color) ?? 'var(--muted-foreground)';
  return (
    <Link to="/items/$itemType" params={{ itemType: type.name }} replace className="block">
      <Card className="flex items-center gap-4 p-4 transition-colors hover:bg-accent">
        <span
          className="flex size-12 shrink-0 items-center justify-center rounded-xl"
          style={{ color, backgroundColor: `color-mix(in srgb, ${color} 10%, transparent)` }}
        >
          <Icon className="size-7" aria-hidden />
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-lg font-semibold">{type.displayName}</p>
          <p className="text-sm text-muted-foreground">
            {t('itemsAvailable', { count: type.total })}
          </p>
          <p className="text-sm font-medium" style={{ color }}>
            {t('inYourList', { count: type.rated })}
          </p>
        </div>
        <ChevronRight className="size-5 text-muted-foreground" aria-hidden />
      </Card>
    </Link>
  );
}

/** HOME-06: shown when no schema is active. */
export function ComingSoonCard() {
  const { t } = useTranslation();
  return (
    <Card aria-disabled className="flex items-center gap-4 p-4 opacity-60">
      <Lock className="size-10 shrink-0 text-muted-foreground" aria-hidden />
      <div>
        <p className="text-lg font-semibold">{t('moreCategoriesTitle')}</p>
        <p className="text-sm text-muted-foreground">{t('moreCategoriesSubtitle')}</p>
      </div>
    </Card>
  );
}

export function HomePage() {
  const { t } = useTranslation();
  // CACHE-01: 5-minute schema cache; the refresh button bypasses it.
  const schemas = $api.useQuery('get', '/api/schemas', {}, { staleTime: 5 * 60 * 1000 });
  const active = (schemas.data?.schemas ?? []).filter((s) => s.is_active);
  // HOME-03: counts reload on every hub visit; a failed or pending stats request shows 0.
  const stats = useQueries({
    queries: active.map((s) => ({
      ...$api.queryOptions('get', '/api/stats/type/{type}', { params: { path: { type: s.name } } }),
      refetchOnMount: 'always' as const,
    })),
  });
  const refresh = () => Promise.all([schemas.refetch(), ...stats.map((q) => q.refetch())]);
  const types: HubType[] = active.map((s, i) => ({
    name: s.name,
    displayName: typeName(s.name, s.display_name, t),
    icon: s.icon,
    color: s.color,
    total: stats[i]?.data?.total_items ?? 0,
    rated: stats[i]?.data?.user_rated_count ?? 0,
  }));
  const refreshing = schemas.isFetching || stats.some((q) => q.isFetching);

  return (
    <Screen title={t('appTitle')} avatar>
      {schemas.data ? (
        <div className="flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <h2 className="text-xl font-semibold">{t('yourPreferenceLists')}</h2>
            <Button
              variant="ghost"
              size="icon"
              aria-label={t('refresh')}
              disabled={refreshing}
              onClick={refresh}
            >
              <RefreshCw className={refreshing ? 'animate-spin' : undefined} />
            </Button>
          </div>
          {types.length === 0 ? (
            <ComingSoonCard />
          ) : (
            types.map((type) => <TypeCard key={type.name} type={type} />)
          )}
        </div>
      ) : schemas.isError ? (
        <div className="flex flex-col items-center gap-4 py-16 text-center">
          <CircleAlert className="size-12 text-destructive" aria-hidden />
          <p>{t('failedToLoadItemTypes')}</p>
          <Button onClick={() => schemas.refetch()}>{t('retry')}</Button>
        </div>
      ) : (
        <Loader2
          role="status"
          aria-label={t('loading')}
          className="mx-auto my-16 size-8 animate-spin text-muted-foreground"
        />
      )}
    </Screen>
  );
}
