import type { components } from '@alacarte/api-client';
import { type DisplayValue, itemDisplay, type RatingBadges, ratingBadges } from '@alacarte/domain';
import { Badge } from '@alacarte/ui/components/badge';
import { Card } from '@alacarte/ui/components/card';
import { Link } from '@tanstack/react-router';
import { User, Users } from 'lucide-react';
import { type ReactNode, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { accentColor, resolveIcon } from '../lib/icons';
import { formatGrade, useCommunityStats } from '../lib/ratings';

type Item = components['schemas']['ItemOut'];
type Schema = components['schemas']['SchemaSummary'];

/** LIST-09: `avg (count)` in the community colour, `0` in grey when nobody rated, while loading and when the request failed. */
export function StatsBadge({
  itemId,
  stats,
}: {
  itemId: number;
  stats?: Partial<components['schemas']['CommunityStats']>;
}) {
  const { i18n } = useTranslation();
  // The All tab has no user ratings: only `community` is read. Its grade is formatted here (I18N-09), not from `text`.
  const { community } = ratingBadges([], itemId, 0, stats);
  return (
    <Badge
      variant="outline"
      className={community.count > 0 ? 'border-community text-community' : 'text-muted-foreground'}
    >
      {community.count > 0
        ? `${formatGrade(i18n.language, community.average)} (${community.count})`
        : community.text}
    </Badge>
  );
}

/** CACHE-03: one request per card, so only loaded items fetch; a failed one shows no stats. */
export function CommunityBadge({ itemId }: { itemId: number }) {
  return <StatsBadge itemId={itemId} stats={useCommunityStats(itemId).data} />;
}

/** LIST-10: own grade (purple, person icon) and, when others shared ratings with the user, their count (green). Nothing when neither applies. */
export function MyListBadges({
  badges,
}: {
  badges: Pick<RatingBadges, 'personal' | 'recommendation'>;
}) {
  const { t, i18n } = useTranslation();
  const { personal, recommendation } = badges;
  return (
    <div className="flex flex-col items-end gap-1">
      {personal && (
        <Badge variant="outline" className="border-personal text-personal" title={t('yourRating')}>
          <User aria-hidden />
          {formatGrade(i18n.language, personal.grade)}
        </Badge>
      )}
      {recommendation && (
        <Badge
          variant="outline"
          className="border-recommendation text-recommendation"
          title={t('recommendationsFromFriends', { count: recommendation.count })}
        >
          <Users aria-hidden />
          {recommendation.count}
        </Badge>
      )}
    </div>
  );
}

/** LIST-08: image or type icon, title, schema badge field, subtitle; `aside` is the right side (community badge on All, rating badges on My list). Tap opens the detail. */
export function ItemCard({
  item,
  schema,
  aside,
}: {
  item: Item;
  schema: Schema;
  aside?: ReactNode;
}) {
  const { t } = useTranslation();
  const { badge, subtitle } = itemDisplay(schema, item.field_values ?? {});
  const show = (v: DisplayValue) => (typeof v === 'boolean' ? t(v ? 'yes' : 'no') : v);
  const Icon = resolveIcon(schema.icon);
  const color = accentColor(schema.color) ?? 'var(--muted-foreground)';
  const [failed, setFailed] = useState<string>();
  return (
    <Link
      to="/items/$itemType/$itemId"
      params={{ itemType: schema.name, itemId: String(item.id) }}
      className="block"
    >
      <Card className="flex items-center gap-3 p-3 transition-colors hover:bg-accent">
        {/* IMG-08: the typed icon sits under the image while it loads and stays when it fails. */}
        <span
          className="relative flex size-[60px] shrink-0 items-center justify-center overflow-hidden rounded-lg"
          style={{ color, backgroundColor: `color-mix(in srgb, ${color} 10%, transparent)` }}
        >
          <Icon className="size-7" aria-hidden />
          {item.image_url && failed !== item.image_url && (
            <img
              src={item.image_url}
              alt=""
              loading="lazy"
              className="absolute inset-0 size-full object-cover"
              onError={() => setFailed(item.image_url ?? undefined)}
            />
          )}
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <p className="truncate font-semibold">{item.name}</p>
            {badge !== undefined && <Badge variant="secondary">{show(badge)}</Badge>}
          </div>
          {subtitle !== '' && (
            <p className="truncate text-sm text-muted-foreground">{show(subtitle)}</p>
          )}
        </div>
        {aside}
      </Card>
    </Link>
  );
}
