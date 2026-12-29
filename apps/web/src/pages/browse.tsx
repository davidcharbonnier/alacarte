import { localized } from '@alacarte/domain';
import { Button } from '@alacarte/ui/components/button';
import { Card } from '@alacarte/ui/components/card';
import { StatePanel } from '@alacarte/ui/components/state-panel';
import { TypeIcon } from '@alacarte/ui/components/type-icon';
import { Link } from '@tanstack/react-router';
import { ChevronRight, Search } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Screen } from '../components/screen';
import { LoadError, Spinner } from '../components/status';
import { rememberTab } from '../lib/items';
import { useSchemas } from '../lib/schemas';

/** Browse: the active item types; a type opens its list (All and My list). The bottom tab of phones, a page on desktop. */
export function BrowsePage() {
  const { t, i18n } = useTranslation();
  const schemas = useSchemas();
  const active = (schemas.data?.schemas ?? []).filter((s) => s.is_active);
  return (
    <Screen title={t('browse')} wide>
      <p className="-mt-2 text-muted-foreground">{t('browseHint')}</p>
      {/* Phones have no top bar search. */}
      <Button asChild variant="outline" className="md:hidden">
        <Link to="/search">
          <Search aria-hidden />
          {t('searchAllTypes')}
        </Link>
      </Button>
      {!schemas.data ? (
        schemas.isError ? (
          <LoadError message={t('failedToLoadItemTypes')} onRetry={() => schemas.refetch()} />
        ) : (
          <Spinner />
        )
      ) : active.length === 0 ? (
        <StatePanel
          illustration="notebook"
          title={t('moreCategoriesTitle')}
          body={t('moreCategoriesSubtitle')}
        />
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {active.map((s) => (
            <li key={s.name}>
              <Link
                to="/items/$itemType"
                params={{ itemType: s.name }}
                onClick={() => rememberTab(s.name, 'all')}
                className="block rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <Card className="flex items-center gap-4 p-4 transition-colors hover:bg-secondary">
                  <TypeIcon icon={s.icon} color={s.color} size={24} tile />
                  <span className="min-w-0 flex-1 truncate font-serif text-lg">
                    {localized(s.display_name, i18n.language)}
                  </span>
                  <ChevronRight className="size-5 text-muted-foreground" aria-hidden />
                </Card>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Screen>
  );
}
