import type { components } from '@alacarte/api-client';
import { localized } from '@alacarte/domain';
import { Button } from '@alacarte/ui/components/button';
import { Card } from '@alacarte/ui/components/card';
import { ItemCard } from '@alacarte/ui/components/item-card';
import { RatingBadge } from '@alacarte/ui/components/rating-badge';
import { TYPE_COLOR_CLASS, TypeIcon, typeColorVars } from '@alacarte/ui/components/type-icon';
import { cn } from '@alacarte/ui/lib/utils';
import { useQueries } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { Lock, RefreshCw, Star } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { HomeRail } from '../components/home-rail';
import { RouterLink } from '../components/router-link';
import { Screen } from '../components/screen';
import { LoadError, Spinner } from '../components/status';
import { $api } from '../lib/api';
import { rememberTab } from '../lib/items';
import { formatGrade, recentRatings, useViewerRatings } from '../lib/ratings';
import { useSchemas } from '../lib/schemas';

export interface HubType {
  name: string;
  displayName: string;
  icon: string;
  color: string;
  total: number;
  rated: number;
}

/** HOME-02 tile: schema icon and colour, type name (D-20), how many of the type the user rated (a bar in the type colour); opens the type's My list, or All while nothing is rated. */
export function TypeCard({ type }: { type: HubType }) {
  const { t } = useTranslation();
  const vars = typeColorVars(type.color);
  return (
    <Link
      to="/items/$itemType"
      params={{ itemType: type.name }}
      replace
      onClick={() => rememberTab(type.name, type.rated > 0 ? 'mine' : 'all')}
      className="block h-full rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
    >
      <Card className="flex h-full flex-col gap-3 p-4 transition-colors hover:bg-secondary">
        <div className="flex items-center gap-3">
          <TypeIcon icon={type.icon} color={type.color} size={24} tile />
          <p className="min-w-0 flex-1 truncate font-serif text-lg">{type.displayName}</p>
        </div>
        <div className={cn(vars ? TYPE_COLOR_CLASS : 'text-muted-foreground')} style={vars}>
          <p className="mb-2 text-sm font-medium tabular-nums">
            {t('ratedOfTotal', { rated: type.rated, total: type.total })}
          </p>
          <div aria-hidden className="h-1.5 overflow-hidden rounded-full bg-current/15">
            <div
              className="h-full rounded-full bg-current"
              style={{
                width: `${type.total ? Math.min(100, (type.rated / type.total) * 100) : 0}%`,
              }}
            />
          </div>
        </div>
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

type Schema = components['schemas']['SchemaSummary'];

/** Plan: Home. My latest ratings and the ones shared with me, newest first, about ten. */
function RecentActivity({ schemas }: { schemas: Schema[] }) {
  const { t, i18n } = useTranslation();
  const viewer = useViewerRatings();
  const { data: user } = $api.useQuery('get', '/api/user/me');
  const recent = recentRatings(viewer.data ?? [], schemas);
  return (
    <section aria-labelledby="recent" className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-3">
        <h2 id="recent" className="text-xl font-semibold">
          {t('recentActivity')}
        </h2>
        {/* My list holds own ratings only, so there is nothing more to see without one. */}
        {viewer.data?.some((r) => r.user_id === user?.ID) && (
          <Button asChild variant="link" className="px-0">
            <Link to="/my-list">{t('seeAllMyList')}</Link>
          </Button>
        )}
      </div>
      {viewer.isError && !viewer.data ? (
        <LoadError message={t('failedToLoadRatings')} onRetry={() => viewer.refetch()} />
      ) : recent.length === 0 ? (
        viewer.isPending ? (
          <Spinner className="my-6" />
        ) : (
          <p className="text-muted-foreground">{t('recentActivityEmpty')}</p>
        )
      ) : (
        <ul className="flex flex-col gap-3">
          {recent.map(({ rating: r, schema }) => {
            const mine = r.user_id === user?.ID;
            const author = r.user.display_name.trim() || t('anonymousUser');
            return (
              <li key={r.ID}>
                <ItemCard
                  name={r.item.name}
                  subtitle={mine ? undefined : t('sharedByUser', { userName: author })}
                  icon={schema.icon}
                  color={schema.color}
                  href={`/items/${schema.name}/${r.item_id}`}
                  linkComponent={RouterLink}
                  aside={
                    <RatingBadge
                      variant={mine ? 'personal' : 'recommendation'}
                      label={mine ? t('yourRating') : t('sharedRatings')}
                      value={formatGrade(i18n.language, r.grade)}
                    />
                  }
                />
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

export function HomePage() {
  const { t, i18n } = useTranslation();
  // CACHE-01: 5-minute schema cache; the refresh button bypasses it.
  const schemas = useSchemas();
  const active = (schemas.data?.schemas ?? []).filter((s) => s.is_active);
  // HOME-03: counts reload on every hub visit; a failed or pending stats request shows 0.
  const stats = useQueries({
    queries: active.map((s) => ({
      ...$api.queryOptions('get', '/api/stats/type/{type}', { params: { path: { type: s.name } } }),
      refetchOnMount: 'always' as const,
    })),
  });
  // HOME-07: the refresh also reloads the viewer ratings (the lists' badges and the privacy screen read them).
  const viewer = useViewerRatings();
  const me = $api.useQuery('get', '/api/user/me');
  const refresh = () =>
    Promise.all([schemas.refetch(), ...stats.map((q) => q.refetch()), viewer.refetch()]);
  const types: HubType[] = active.map((s, i) => ({
    name: s.name,
    displayName: localized(s.display_name, i18n.language),
    icon: s.icon,
    color: s.color,
    total: stats[i]?.data?.total_items ?? 0,
    rated: stats[i]?.data?.user_rated_count ?? 0,
  }));
  const refreshing = schemas.isFetching || stats.some((q) => q.isFetching) || viewer.isFetching;
  const name = me.data?.display_name || me.data?.email?.split('@')[0];

  return (
    <Screen
      title={name ? t('greetingName', { name }) : t('appTitle')}
      wide
      actions={
        schemas.data && (
          <Button
            variant="ghost"
            size="icon"
            aria-label={t('refresh')}
            title={t('refresh')}
            disabled={refreshing}
            onClick={refresh}
          >
            <RefreshCw className={refreshing ? 'animate-spin' : undefined} />
          </Button>
        )
      }
    >
      {schemas.data ? (
        <>
          {types.length > 0 && (
            <Button asChild className="w-full sm:w-auto sm:self-start">
              <Link to="/browse">
                <Star aria-hidden />
                {t('rateSomethingNew')}
              </Link>
            </Button>
          )}
          <section aria-labelledby="types" className="flex flex-col gap-3">
            <h2 id="types" className="text-xl font-semibold">
              {t('yourPreferenceLists')}
            </h2>
            {types.length === 0 ? (
              <ComingSoonCard />
            ) : (
              <ul className="grid gap-3 sm:grid-cols-2">
                {types.map((type) => (
                  <li key={type.name}>
                    <TypeCard type={type} />
                  </li>
                ))}
              </ul>
            )}
          </section>
          {types.length > 0 && <RecentActivity schemas={active} />}
          <div className="xl:hidden">
            <HomeRail />
          </div>
        </>
      ) : schemas.isError ? (
        <LoadError message={t('failedToLoadItemTypes')} onRetry={() => schemas.refetch()} />
      ) : (
        <Spinner />
      )}
    </Screen>
  );
}
