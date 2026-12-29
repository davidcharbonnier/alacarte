import { itemDisplay, ratingBadges } from '@alacarte/domain';
import { ItemCard as ItemRow } from '@alacarte/ui-native/components/item-card';
import { RatingBadge } from '@alacarte/ui-native/components/rating-badge';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { $api } from '../lib/api';
import { type Item, type Rating, STALE_TIME } from '../lib/items';
import { formatGrade } from '../lib/ratings';
import type { SchemaSummary } from '../lib/schemas';

/** All-tab right side (LIST-09): community badge, grey `0` while loading, failed or unrated. */
export function CommunityBadge({ itemId }: { itemId: number }) {
  const { t, i18n } = useTranslation();
  const { data: stats } = $api.useQuery(
    'get',
    '/api/stats/community/{id}',
    { params: { path: { id: itemId } } },
    { staleTime: STALE_TIME },
  );
  // The grade is formatted here (I18N-09), not from `text`.
  const { community } = ratingBadges([], itemId, 0, stats);
  return (
    <RatingBadge
      variant="community"
      label={t('communityRatings')}
      empty={community.count === 0}
      value={
        community.count > 0
          ? `${formatGrade(community.average, i18n.language)} (${community.count})`
          : community.text
      }
    />
  );
}

/** My-list right side (LIST-10): own grade (sage) and recommendation count (terracotta), when any. */
export function RatingAside({
  item,
  ratings,
  userId,
}: {
  item: Item;
  ratings: Rating[];
  userId: number;
}) {
  const { t, i18n } = useTranslation();
  const { personal, recommendation } = ratingBadges(ratings, item.id, userId);
  return (
    <View className="items-end gap-1">
      {personal && (
        <RatingBadge
          variant="personal"
          label={t('myRating')}
          value={formatGrade(personal.grade, i18n.language)}
        />
      )}
      {recommendation && (
        <RatingBadge
          variant="recommendation"
          label={t('recommendations')}
          value={String(recommendation.count)}
        />
      )}
    </View>
  );
}

/** Card of both tabs (LIST-08); `aside` is the tab's right side. Mounted only for rendered rows (CACHE-03). */
export function ItemCard({
  item,
  schema,
  aside,
  onPress,
  typeName,
}: {
  item: Item;
  schema: SchemaSummary;
  /** Cross-type lists: the type's name, before the subtitle. */
  typeName?: string;
  aside: ReactNode;
  onPress: () => void;
}) {
  const { t, i18n } = useTranslation();
  const { badge, subtitle } = itemDisplay(schema, item, i18n.language);
  const text = (v: string | boolean) => (typeof v === 'boolean' ? t(v ? 'yes' : 'no') : v);
  return (
    <ItemRow
      name={item.name}
      image={item.image_url}
      icon={schema.icon}
      color={schema.color}
      badge={badge !== undefined ? text(badge) : undefined}
      subtitle={
        [typeName, subtitle !== '' ? text(subtitle) : ''].filter(Boolean).join(' · ') || undefined
      }
      aside={aside}
      onPress={onPress}
    />
  );
}
