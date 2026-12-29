import type { components } from '@alacarte/api-client';
import { type DisplayValue, itemDisplay, type RatingBadges, ratingBadges } from '@alacarte/domain';
import { ItemCard as UiItemCard } from '@alacarte/ui/components/item-card';
import { RatingBadge } from '@alacarte/ui/components/rating-badge';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { formatGrade, useCommunityStats } from '../lib/ratings';
import { RouterLink } from './router-link';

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
  const { t, i18n } = useTranslation();
  // The All tab has no user ratings: only `community` is read. Its grade is formatted here (I18N-09), not from `text`.
  const { community } = ratingBadges([], itemId, 0, stats);
  return (
    <RatingBadge
      variant="community"
      label={t('communityRatings')}
      empty={community.count === 0}
      value={
        community.count > 0
          ? `${formatGrade(i18n.language, community.average)} (${community.count})`
          : community.text
      }
    />
  );
}

/** CACHE-03: one request per card, so only loaded items fetch; a failed one shows no stats. */
export function CommunityBadge({ itemId }: { itemId: number }) {
  return <StatsBadge itemId={itemId} stats={useCommunityStats(itemId).data} />;
}

/** LIST-10: own grade (sage, person icon) and, when others shared ratings with the user, their count (terracotta). Nothing when neither applies. */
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
        <RatingBadge
          variant="personal"
          label={t('yourRating')}
          value={formatGrade(i18n.language, personal.grade)}
        />
      )}
      {recommendation && (
        <RatingBadge
          variant="recommendation"
          label={t('recommendationsFromFriends', { count: recommendation.count })}
          value={String(recommendation.count)}
        />
      )}
    </div>
  );
}

/** LIST-08: image or type icon, title, schema badge field, subtitle; `aside` is the right side (community badge on All, rating badges on My list). Tap opens the detail. */
export function ItemCard({
  item,
  schema,
  aside,
  variant,
  typeName,
}: {
  item: Item;
  schema: Schema;
  /** Cross-type lists: the type's name, before the subtitle. */
  typeName?: string;
  aside?: ReactNode;
  variant?: 'list' | 'grid';
}) {
  const { t, i18n } = useTranslation();
  const { badge, subtitle } = itemDisplay(schema, item.field_values, i18n.language);
  const show = (v: DisplayValue) => (typeof v === 'boolean' ? t(v ? 'yes' : 'no') : v);
  return (
    <UiItemCard
      variant={variant}
      name={item.name}
      badge={badge === undefined ? undefined : String(show(badge))}
      subtitle={
        [typeName, subtitle === '' ? '' : String(show(subtitle))].filter(Boolean).join(' · ') ||
        undefined
      }
      image={item.image_url}
      icon={schema.icon}
      color={schema.color}
      aside={aside}
      href={`/items/${schema.name}/${item.id}`}
      linkComponent={RouterLink}
    />
  );
}
