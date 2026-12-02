import { itemDisplay, ratingBadges } from '@alacarte/domain';
import { Image } from 'expo-image';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Text, View } from 'react-native';
import { $api } from '../lib/api';
import { materialIconName } from '../lib/icons';
import { type Item, STALE_TIME } from '../lib/items';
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

/** All-tab card (LIST-08/09). Mounted only for rendered rows, so stats load for visible items only (CACHE-03). */
export function ItemCard({
  item,
  schema,
  onPress,
}: {
  item: Item;
  schema: SchemaSummary;
  onPress: () => void;
}) {
  const { t } = useTranslation();
  const theme = useTheme();
  // A failed or pending request leaves `data` undefined: badge `0` (LIST-09).
  const { data: stats } = $api.useQuery(
    'get',
    '/api/stats/community/{id}',
    { params: { path: { id: item.id } } },
    { staleTime: STALE_TIME },
  );
  const { community } = ratingBadges([], item.id, 0, stats);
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
        <Text
          style={{
            color: community.count > 0 ? theme.community : theme.mutedForeground,
            fontWeight: '600',
          }}
        >
          {community.text}
        </Text>
      </View>
    </Card>
  );
}
