import type { components } from '@alacarte/api-client';
import { itemDisplay, ratingBadges, typeName } from '@alacarte/domain';
import { useQueryClient } from '@tanstack/react-query';
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { type ReactNode, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, Text, View } from 'react-native';
import { $api } from '../lib/api';
import { COMMUNITY_KEY, type Item, STALE_TIME, VIEWER_RATINGS_KEY } from '../lib/items';
import { formatGrade, useRatingMutations } from '../lib/ratings';
import { failureMessage } from '../lib/request-error';
import type { SchemaSummary } from '../lib/schemas';
import { itemKey } from '../lib/use-item';
import { radii, spacing, useTheme } from '../theme';
import { Avatar } from './avatar';
import { Button } from './button';
import { Card } from './card';
import { ConfirmDialog } from './confirm-dialog';
import { Icon } from './icon';
import { ImageViewer } from './image-viewer';
import { ShareDialog } from './share-dialog';
import { Stars } from './stars';
import { useToast } from './toast';

type Rating = components['schemas']['Rating'];

// DET-04: icon by field type.
const FIELD_ICONS: Record<string, 'tag' | 'list'> = {
  number: 'tag',
  select: 'list',
  enum: 'list',
};

const IMAGE_MAX_HEIGHT = 250;

function Title({ children }: { children: ReactNode }) {
  const theme = useTheme();
  return (
    <Text style={{ color: theme.foreground, fontSize: 18, fontWeight: '600' }}>{children}</Text>
  );
}

function Note({ text, empty }: { text: string; empty?: boolean }) {
  const theme = useTheme();
  return (
    <Text style={{ color: theme.mutedForeground, fontStyle: empty ? 'italic' : 'normal' }}>
      {text}
    </Text>
  );
}

function IconButton({
  icon,
  label,
  onPress,
  disabled,
}: {
  icon: React.ComponentProps<typeof Icon>['name'];
  label: string;
  onPress?: () => void;
  disabled?: boolean;
}) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!disabled }}
      disabled={disabled}
      hitSlop={spacing.sm}
      onPress={onPress}
    >
      <Icon name={icon} color={disabled ? theme.mutedForeground : theme.primary} />
    </Pressable>
  );
}

function Hint({ title, message }: { title: string; message: string }) {
  const theme = useTheme();
  return (
    <View style={{ gap: spacing.xs }}>
      <Text style={{ color: theme.foreground, fontWeight: '600' }}>{title}</Text>
      <Note text={message} />
    </View>
  );
}

/**
 * Item detail body (section 10): header card with the owner-only edit button (D-09), schema
 * fields, description, image with full-screen viewer, community, my rating and recommendations.
 * `ratings` are the viewer's ratings (own and shared with them), `myId` the signed-in user.
 */
export function ItemDetail({
  item,
  schema,
  myId,
  ratings,
}: {
  item: Item;
  schema: SchemaSummary;
  myId: number;
  ratings: Rating[];
}) {
  const { t, i18n } = useTranslation();
  const theme = useTheme();
  const router = useRouter();
  const queryClient = useQueryClient();
  const [refreshing, setRefreshing] = useState(false);
  const [zoomed, setZoomed] = useState(false);
  const [failedUri, setFailedUri] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [sharing, setSharing] = useState(false);
  const toast = useToast();
  const { remove } = useRatingMutations();
  const stats = $api.useQuery(
    'get',
    '/api/stats/community/{id}',
    { params: { path: { id: item.id } } },
    { staleTime: STALE_TIME },
  );
  const { community } = ratingBadges([], item.id, myId, stats.data);
  const { badge, rows } = itemDisplay(schema, item);
  const text = (v: string | boolean) => (typeof v === 'boolean' ? t(v ? 'yes' : 'no') : v);
  const decimal = (n: number) => formatGrade(n, i18n.language);
  const description = typeof item.description === 'string' ? item.description.trim() : '';
  const ofItem = ratings.filter((r) => r.item_id === item.id);
  const mine = ofItem.find((r) => r.user_id === myId);
  const others = ofItem.filter((r) => r.user_id !== myId);
  const uri = item.image_url;
  const showImage = !!uri && uri !== failedUri;
  const params = { itemType: schema.name, itemId: String(item.id) };

  // DET-02. shortcut: expo-image cannot evict one URL; a replaced image has a new URL, and the
  // edit slice (IMG-07) evicts after an upload.
  async function refresh() {
    setRefreshing(true);
    setFailedUri(null);
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: itemKey(schema.name, item.id) }),
      queryClient.invalidateQueries({ queryKey: VIEWER_RATINGS_KEY }),
      queryClient.invalidateQueries({
        queryKey: [...COMMUNITY_KEY, { params: { path: { id: item.id } } }],
      }),
    ]);
    setRefreshing(false);
  }

  // RATE-10, D-24: always show the result; the mutation refreshes the ratings behind the card.
  async function deleteRating(id: number) {
    try {
      await remove.mutateAsync({ id, item_id: item.id });
      toast.success(t('ratingDeleted'));
    } catch (e) {
      toast.error(failureMessage(t, e, 'couldNotDeleteRating'));
    }
    setDeleting(false);
  }

  return (
    <ScrollView
      contentContainerStyle={{ gap: spacing.md, padding: spacing.md }}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} />}
    >
      <Card>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
          <View style={{ flex: 1, gap: spacing.xs }}>
            <Text style={{ color: theme.foreground, fontSize: 22, fontWeight: '700' }}>
              {item.name}
            </Text>
            {badge !== undefined && (
              <Text style={{ color: theme.primary, fontWeight: '500' }}>{text(badge)}</Text>
            )}
          </View>
          {item.user_id === myId && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('editItemTooltip')}
              hitSlop={spacing.sm}
              onPress={() => router.push({ pathname: '/items/[itemType]/edit/[itemId]', params })}
            >
              <Icon name="edit" color={theme.primary} />
            </Pressable>
          )}
        </View>
      </Card>

      {(rows.length > 0 || description !== '' || showImage) && (
        <Card>
          <View style={{ gap: spacing.md }}>
            {rows.map((row) => {
              const type = schema.fields.find((f) => f.key === row.key)?.field_type;
              const icon =
                typeof row.value === 'boolean'
                  ? row.value
                    ? 'check-circle'
                    : 'radio-button-unchecked'
                  : (FIELD_ICONS[type ?? ''] ?? 'text-fields');
              return (
                <View
                  key={row.key}
                  accessible
                  accessibilityLabel={`${row.label}: ${text(row.value)}`}
                  style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}
                >
                  <Icon name={icon} size={20} color={theme.mutedForeground} />
                  <View style={{ flex: 1 }}>
                    <Text style={{ color: theme.mutedForeground, fontSize: 12 }}>{row.label}</Text>
                    <Text style={{ color: theme.foreground }}>{text(row.value)}</Text>
                  </View>
                </View>
              );
            })}
            {description !== '' && (
              <View style={{ gap: spacing.xs }}>
                <View style={{ height: 1, backgroundColor: theme.border }} />
                <Text style={{ color: theme.mutedForeground, fontSize: 12 }}>
                  {t('description')}
                </Text>
                <Text style={{ color: theme.foreground }}>{description}</Text>
              </View>
            )}
            {showImage && (
              <Pressable
                accessibilityRole="imagebutton"
                accessibilityLabel={t('imageLabel')}
                onPress={() => setZoomed(true)}
                style={{
                  height: IMAGE_MAX_HEIGHT,
                  borderRadius: radii.md,
                  overflow: 'hidden',
                  backgroundColor: theme.muted,
                }}
              >
                <Image
                  testID="detail-image"
                  source={{ uri }}
                  cachePolicy="disk"
                  contentFit="contain"
                  style={{ flex: 1 }}
                  onError={() => setFailedUri(uri)}
                />
              </Pressable>
            )}
          </View>
        </Card>
      )}
      {zoomed && !!uri && <ImageViewer uri={uri} onClose={() => setZoomed(false)} />}

      <Card>
        <View style={{ gap: spacing.sm }}>
          <Title>{t('communityRatings')}</Title>
          {stats.isLoading ? (
            <ActivityIndicator color={theme.primary} />
          ) : community.count > 0 ? (
            <>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
                <Stars grade={community.average} color={theme.community} />
                <Text style={{ color: theme.community, fontWeight: '600' }}>
                  {decimal(community.average)}
                </Text>
              </View>
              <Note text={t('ratingsCount', { count: community.count })} />
              <Note text={t('averageRating', { rating: decimal(community.average) })} />
            </>
          ) : (
            <Hint title={t('noRatingsYet')} message={t('beFirstToRate', { itemName: item.name })} />
          )}
        </View>
      </Card>

      <Card>
        <View style={{ gap: spacing.sm }}>
          <Title>{t('myRating')}</Title>
          {mine ? (
            <>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
                <Stars grade={mine.grade} color={theme.personal} />
                <Text style={{ color: theme.personal, fontWeight: '600' }}>
                  {decimal(mine.grade)}
                </Text>
                <View style={{ flex: 1 }} />
                <IconButton
                  icon="edit"
                  label={t('editRating')}
                  onPress={() =>
                    router.push({
                      pathname: '/rating/edit/[ratingId]',
                      params: { ratingId: String(mine.ID) },
                    })
                  }
                />
                <IconButton
                  icon="share"
                  label={t('shareRating')}
                  onPress={() => setSharing(true)}
                />
                <IconButton
                  icon="delete"
                  label={t('deleteRating')}
                  onPress={() => setDeleting(true)}
                />
              </View>
              {mine.note.trim() !== '' ? (
                <Note text={mine.note} />
              ) : (
                <Note text={t('noNotesAdded')} empty />
              )}
            </>
          ) : (
            <>
              <Hint
                title={t('haventRatedYet', { itemName: item.name })}
                message={t('addRatingToBuild')}
              />
              <Button
                label={t('rateThisItem', {
                  itemType: typeName(schema.name, schema.display_name, t),
                })}
                onPress={() =>
                  router.push({ pathname: '/rating/create/[itemType]/[itemId]', params })
                }
              />
            </>
          )}
        </View>
      </Card>

      {mine && sharing && (
        <ShareDialog rating={mine} myId={myId} onClose={() => setSharing(false)} />
      )}

      {mine && (
        <ConfirmDialog
          visible={deleting}
          destructive
          title={t('deleteRatingConfirmation')}
          message={t('deleteRatingWarning')}
          confirmLabel={t('delete')}
          confirmDisabled={remove.isPending}
          hideCancel={remove.isPending}
          onConfirm={() => deleteRating(mine.ID)}
          onCancel={() => setDeleting(false)}
        >
          <Note
            text={
              mine.viewers?.length
                ? t('deleteRatingWithSharing', { count: mine.viewers.length })
                : t('deleteRatingGenericSharing')
            }
          />
        </ConfirmDialog>
      )}

      <Card>
        <View style={{ gap: spacing.md }}>
          <Title>{t('recommendations')}</Title>
          {others.length === 0 ? (
            <Hint
              title={t('noSharedRatings')}
              message={t('noSharedRatingsMessage', { itemName: item.name })}
            />
          ) : (
            others.map((r) => {
              const name = r.user.display_name || t('anonymousUser');
              return (
                <View key={r.ID} style={{ flexDirection: 'row', gap: spacing.md }}>
                  <Avatar name={name} uri={r.user.avatar} size={36} />
                  <View style={{ flex: 1, gap: spacing.xs }}>
                    <Text style={{ color: theme.foreground, fontWeight: '600' }}>{name}</Text>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
                      <Stars grade={r.grade} color={theme.recommendation} size={16} />
                      <Text style={{ color: theme.recommendation, fontWeight: '600' }}>
                        {decimal(r.grade)}
                      </Text>
                    </View>
                    {r.note.trim() !== '' && <Note text={r.note} />}
                  </View>
                </View>
              );
            })
          )}
        </View>
      </Card>
    </ScrollView>
  );
}
