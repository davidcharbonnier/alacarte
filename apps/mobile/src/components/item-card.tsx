import { itemDisplay, ratingBadges } from '@alacarte/domain';
import { Image } from 'expo-image';
import { type ReactNode, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Text, View } from 'react-native';
import { $api } from '../lib/api';
import { materialIconName } from '../lib/icons';
import { type Item, type Rating, STALE_TIME } from '../lib/items';
import { formatGrade } from '../lib/ratings';
import { type SchemaSummary, schemaColor } from '../lib/schemas';
import { radii, spacing, useTheme } from '../theme';
import { Card } from './card';
import { Icon } from './icon';

const IMAGE_SIZE = 60;

function Thumb({ item, schema }: { item: Item; schema: SchemaSummary }) {
  const theme = useTheme();
  const [failed, setFailed] = useState(false);
  const uri = item.image_url;
  return (
    <View
      style={{
        width: IMAGE_SIZE,
        height: IMAGE_SIZE,
        borderRadius: radii.md,
        overflow: 'hidden',
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: theme.muted,
      }}
    >
      {/* The type icon shows while the image loads and when it fails (IMG-08). */}
      <Icon name={materialIconName(schema.icon)} size={28} color={schemaColor(schema.color)} />
      {!!uri && !failed && (
        <Image
          source={{ uri }}
          cachePolicy="disk"
          contentFit="cover"
          style={{ position: 'absolute', width: IMAGE_SIZE, height: IMAGE_SIZE }}
          onError={() => setFailed(true)}
        />
      )}
    </View>
  );
}

/** All-tab right side (LIST-09): community badge, grey `0` while loading, failed or unrated. */
export function CommunityBadge({ itemId }: { itemId: number }) {
  const theme = useTheme();
  const { i18n } = useTranslation();
  const { data: stats } = $api.useQuery(
    'get',
    '/api/stats/community/{id}',
    { params: { path: { id: itemId } } },
    { staleTime: STALE_TIME },
  );
  // The grade is formatted here (I18N-09), not from `text`.
  const { community } = ratingBadges([], itemId, 0, stats);
  return (
    <Text
      style={{
        color: community.count > 0 ? theme.community : theme.mutedForeground,
        fontWeight: '600',
      }}
    >
      {community.count > 0
        ? `${formatGrade(community.average, i18n.language)} (${community.count})`
        : community.text}
    </Text>
  );
}

/** My-list right side (LIST-10): own grade (purple) and recommendation count (green), when any. */
export function RatingAside({
  item,
  ratings,
  userId,
}: {
  item: Item;
  ratings: Rating[];
  userId: number;
}) {
  const theme = useTheme();
  const { i18n } = useTranslation();
  const { personal, recommendation } = ratingBadges(ratings, item.id, userId);
  return (
    <View style={{ alignItems: 'flex-end', gap: spacing.xs }}>
      {personal && (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs }}>
          <Icon name="person" size={16} color={theme.personal} />
          <Text style={{ color: theme.personal, fontWeight: '600' }}>
            {formatGrade(personal.grade, i18n.language)}
          </Text>
        </View>
      )}
      {recommendation && (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs }}>
          <Icon name="group" size={16} color={theme.recommendation} />
          <Text style={{ color: theme.recommendation, fontWeight: '600' }}>
            {recommendation.count}
          </Text>
        </View>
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
}: {
  item: Item;
  schema: SchemaSummary;
  aside: ReactNode;
  onPress: () => void;
}) {
  const { t } = useTranslation();
  const theme = useTheme();
  const { badge, subtitle } = itemDisplay(schema, item);
  const text = (v: string | boolean) => (typeof v === 'boolean' ? t(v ? 'yes' : 'no') : v);
  return (
    <Card onPress={onPress} accessibilityLabel={item.name}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
        <Thumb item={item} schema={schema} />
        <View style={{ flex: 1, gap: spacing.xs }}>
          <Text
            numberOfLines={2}
            style={{ color: theme.foreground, fontSize: 16, fontWeight: '700' }}
          >
            {item.name}
          </Text>
          {badge !== undefined && (
            <Text numberOfLines={1} style={{ color: theme.primary, fontWeight: '500' }}>
              {text(badge)}
            </Text>
          )}
          {subtitle !== '' && (
            <Text numberOfLines={1} style={{ color: theme.mutedForeground }}>
              {text(subtitle)}
            </Text>
          )}
        </View>
        {aside}
      </View>
    </Card>
  );
}
