import type { components } from '@alacarte/api-client';
import { itemDisplay, localized, ratingBadges } from '@alacarte/domain';
import { Button } from '@alacarte/ui-native/components/button';
import { Icon } from '@alacarte/ui-native/components/icon';
import { Separator } from '@alacarte/ui-native/components/separator';
import { StarRating } from '@alacarte/ui-native/components/star-rating';
import { Text } from '@alacarte/ui-native/components/text';
import { TypeIcon } from '@alacarte/ui-native/components/type-icon';
import { cn } from '@alacarte/ui-native/lib/utils';
import { useQueryClient } from '@tanstack/react-query';
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import type { LucideIcon } from 'lucide-react-native';
import Circle from 'lucide-react-native/icons/circle';
import CircleCheck from 'lucide-react-native/icons/circle-check';
import List from 'lucide-react-native/icons/list';
import Pencil from 'lucide-react-native/icons/pencil';
import Share2 from 'lucide-react-native/icons/share-2';
import Tag from 'lucide-react-native/icons/tag';
import Trash2 from 'lucide-react-native/icons/trash-2';
import Type from 'lucide-react-native/icons/type';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, View } from 'react-native';
import { $api } from '../lib/api';
import { COMMUNITY_KEY, type Item, STALE_TIME, VIEWER_RATINGS_KEY } from '../lib/items';
import { formatGrade, useRatingMutations } from '../lib/ratings';
import { failureMessage } from '../lib/request-error';
import type { SchemaSummary } from '../lib/schemas';
import { itemKey } from '../lib/use-item';
import { Avatar } from './avatar';
import { Card } from './card';
import { ConfirmDialog } from './confirm-dialog';
import { ImageViewer } from './image-viewer';
import { ShareDialog } from './share-dialog';
import { useToast } from './toast';

type Rating = components['schemas']['Rating'];

// DET-04: icon by field type.
const FIELD_ICONS: Record<string, LucideIcon> = { number: Tag, select: List, enum: List };

function Title({ children }: { children: string }) {
  return (
    <Text variant="h4" role="heading" className="text-lg">
      {children}
    </Text>
  );
}

function Note({ text, empty }: { text: string; empty?: boolean }) {
  return <Text className={cn('text-muted-foreground', empty && 'italic')}>{text}</Text>;
}

function IconButton({
  icon,
  label,
  onPress,
}: {
  icon: LucideIcon;
  label: string;
  onPress: () => void;
}) {
  return (
    <Button variant="ghost" size="icon" accessibilityLabel={label} onPress={onPress}>
      <Icon as={icon} className="text-primary" />
    </Button>
  );
}

function Hint({ title, message }: { title: string; message: string }) {
  return (
    <View className="gap-1">
      <Text className="font-semibold">{title}</Text>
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
  const { badge, rows } = itemDisplay(schema, item, i18n.language);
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
      showsVerticalScrollIndicator={false}
      contentContainerClassName="gap-4 p-4"
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} />}
    >
      <Card className="flex-row items-center gap-4">
        <TypeIcon icon={schema.icon} color={schema.color} size={24} tile />
        <View className="flex-1 gap-1">
          <Text variant="h3" role="heading">
            {item.name}
          </Text>
          {badge !== undefined && <Text className="text-primary font-medium">{text(badge)}</Text>}
        </View>
        {item.user_id === myId && (
          <IconButton
            icon={Pencil}
            label={t('editItemTooltip')}
            onPress={() => router.push({ pathname: '/items/[itemType]/edit/[itemId]', params })}
          />
        )}
      </Card>

      {(rows.length > 0 || description !== '' || showImage) && (
        <Card className="gap-4">
          {rows.map((row) => {
            const type = schema.fields.find((f) => f.key === row.key)?.field_type;
            const glyph =
              typeof row.value === 'boolean'
                ? row.value
                  ? CircleCheck
                  : Circle
                : (FIELD_ICONS[type ?? ''] ?? Type);
            return (
              <View
                key={row.key}
                accessible
                accessibilityLabel={`${row.label}: ${text(row.value)}`}
                className="flex-row items-center gap-4"
              >
                <Icon as={glyph} size={20} className="text-muted-foreground" />
                <View className="flex-1">
                  <Text className="text-muted-foreground text-sm">{row.label}</Text>
                  <Text>{text(row.value)}</Text>
                </View>
              </View>
            );
          })}
          {description !== '' && (
            <View className="gap-1">
              <Separator />
              <Text className="text-muted-foreground text-sm">{t('description')}</Text>
              <Text>{description}</Text>
            </View>
          )}
          {showImage && (
            <Pressable
              accessibilityRole="imagebutton"
              accessibilityLabel={t('imageLabel')}
              onPress={() => setZoomed(true)}
              className="bg-muted h-64 overflow-hidden rounded-lg"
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
        </Card>
      )}
      {zoomed && !!uri && <ImageViewer uri={uri} onClose={() => setZoomed(false)} />}

      <Card className="gap-2">
        <Title>{t('communityRatings')}</Title>
        {stats.isLoading ? (
          <ActivityIndicator colorClassName="accent-primary" />
        ) : community.count > 0 ? (
          <>
            <View className="flex-row items-center gap-2">
              <StarRating
                // The nearest half star, as web.
                grade={Math.round(community.average * 2) / 2}
                variant="community"
                label={`${decimal(community.average)}/5`}
              />
              <Text className="text-community font-semibold">{decimal(community.average)}</Text>
            </View>
            <Note text={t('ratingsCount', { count: community.count })} />
            <Note text={t('averageRating', { rating: decimal(community.average) })} />
          </>
        ) : (
          <Hint title={t('noRatingsYet')} message={t('beFirstToRate', { itemName: item.name })} />
        )}
      </Card>

      <Card className="gap-2">
        <Title>{t('myRating')}</Title>
        {mine ? (
          <>
            <View className="flex-row items-center gap-2">
              <StarRating
                grade={mine.grade}
                variant="personal"
                label={`${decimal(mine.grade)}/5`}
              />
              <Text className="text-personal font-semibold">{decimal(mine.grade)}</Text>
              <View className="flex-1" />
              <IconButton
                icon={Pencil}
                label={t('editRating')}
                onPress={() =>
                  router.push({
                    pathname: '/rating/edit/[ratingId]',
                    params: { ratingId: String(mine.ID) },
                  })
                }
              />
              <IconButton icon={Share2} label={t('shareRating')} onPress={() => setSharing(true)} />
              <IconButton
                icon={Trash2}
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
              onPress={() =>
                router.push({ pathname: '/rating/create/[itemType]/[itemId]', params })
              }
            >
              <Text>
                {t('rateThisItem', { itemType: localized(schema.display_name, i18n.language) })}
              </Text>
            </Button>
          </>
        )}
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

      <Card className="gap-4">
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
              <View key={r.ID} className="flex-row gap-4">
                <Avatar name={name} uri={r.user.avatar} size={36} />
                <View className="flex-1 gap-1">
                  <Text className="font-semibold">{name}</Text>
                  <View className="flex-row items-center gap-2">
                    <StarRating
                      grade={r.grade}
                      variant="recommendation"
                      size={16}
                      label={`${decimal(r.grade)}/5`}
                    />
                    <Text className="text-recommendation font-semibold">{decimal(r.grade)}</Text>
                  </View>
                  {r.note.trim() !== '' && <Note text={r.note} />}
                </View>
              </View>
            );
          })
        )}
      </Card>
    </ScrollView>
  );
}
