import type { components } from '@alacarte/api-client';
import { type DisplayValue, failureKey, initials, itemDisplay, localized } from '@alacarte/domain';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@alacarte/ui/components/alert-dialog';
import { Avatar, AvatarFallback } from '@alacarte/ui/components/avatar';
import { Badge } from '@alacarte/ui/components/badge';
import { Button, buttonVariants } from '@alacarte/ui/components/button';
import { Card, CardContent, CardHeader, CardTitle } from '@alacarte/ui/components/card';
import { ItemThumb } from '@alacarte/ui/components/item-thumb';
import { Link } from '@tanstack/react-router';
import {
  Check,
  Circle,
  Hash,
  List,
  type LucideIcon,
  Pencil,
  RefreshCw,
  SquareCheck,
  Trash2,
  Type,
} from 'lucide-react';
import { type ReactNode, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ImageLightbox } from '../components/image-lightbox';
import { RatingStars } from '../components/rating-stars';
import { Screen } from '../components/screen';
import { ShareRating } from '../components/share-dialog';
import { LoadError, NotFoundPanel, Spinner } from '../components/status';
import { $api } from '../lib/api';
import { type ItemError, useItem } from '../lib/items';
import { useBack } from '../lib/navigation';
import {
  formatGrade,
  itemRatings,
  useCommunityStats,
  useRatingMutations,
  useViewerRatings,
} from '../lib/ratings';
import { useSchemas } from '../lib/schemas';
import { notify } from '../lib/toast';

type Item = components['schemas']['ItemOut'];
type Schema = components['schemas']['SchemaSummary'];
type Rating = components['schemas']['Rating'];
type Stats = components['schemas']['CommunityStats'];

const FIELD_ICON: Record<string, LucideIcon> = {
  number: Hash,
  select: List,
  enum: List,
  checkbox: SquareCheck,
};

/** DET-04, D-25: a checkbox shows a localized Yes/No with the check / empty-circle icon. */
function Value({ value }: { value: DisplayValue }) {
  const { t } = useTranslation();
  if (typeof value !== 'boolean') return <>{value}</>;
  const Icon = value ? Check : Circle;
  return (
    <span className="inline-flex items-center gap-1">
      <Icon className="size-4" aria-hidden />
      {t(value ? 'yes' : 'no')}
    </span>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">{children}</CardContent>
    </Card>
  );
}

/** DET-07: average with stars and count; no ratings (or a failed request, D-08) → `noRatingsYet`. */
function CommunityCard({
  name,
  stats,
  loading,
}: {
  name: string;
  stats?: Stats;
  loading?: boolean;
}) {
  const { t, i18n } = useTranslation();
  return (
    <Section title={t('communityRatings')}>
      {loading ? (
        <Spinner className="my-2" />
      ) : stats && stats.total_ratings > 0 ? (
        <div className="flex flex-col items-center gap-1 text-center">
          <div className="flex items-center gap-2 text-community">
            <RatingStars
              grade={Math.round(stats.average_rating * 2) / 2}
              size={24}
              variant="community"
            />
            <span className="font-semibold">
              {formatGrade(i18n.language, stats.average_rating)}
            </span>
          </div>
          <p className="text-sm text-muted-foreground">
            {t('averageRating', { rating: formatGrade(i18n.language, stats.average_rating) })}
          </p>
          <p className="text-sm text-muted-foreground">
            {t('ratingsCount', { count: stats.total_ratings })}
          </p>
        </div>
      ) : (
        <div className="text-center">
          <p className="font-semibold">{t('noRatingsYet')}</p>
          <p className="text-sm text-muted-foreground">{t('beFirstToRate', { itemName: name })}</p>
        </div>
      )}
    </Section>
  );
}

/**
 * RATE-10, D-24: delete behind an alert dialog. `onDelete` never throws (it shows the toast), so the
 * dialog always closes once it settles; the confirm button stays busy meanwhile.
 */
function DeleteRating({
  rating,
  onDelete,
}: {
  rating: Rating;
  onDelete: (rating: Rating) => Promise<void>;
}) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const shared = rating.viewers?.length ?? 0;
  return (
    <AlertDialog open={open} onOpenChange={(next) => !busy && setOpen(next)}>
      <AlertDialogTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          aria-label={t('deleteRating')}
          title={t('deleteRating')}
        >
          <Trash2 />
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{t('deleteRatingConfirmation')}</AlertDialogTitle>
          <AlertDialogDescription>{t('deleteRatingWarning')}</AlertDialogDescription>
        </AlertDialogHeader>
        <p className="text-sm text-muted-foreground italic">
          {shared > 0
            ? t('deleteRatingWithSharing', { count: shared })
            : t('deleteRatingGenericSharing')}
        </p>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={busy}>{t('cancel')}</AlertDialogCancel>
          <AlertDialogAction
            disabled={busy}
            className={buttonVariants({ variant: 'destructive' })}
            onClick={async (e) => {
              e.preventDefault(); // stay open until the request settles
              setBusy(true);
              await onDelete(rating);
              setBusy(false);
              setOpen(false);
            }}
          >
            {t('delete')}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

/** DET-08: the viewer's own rating with edit, share (dialog, SHARE-02..09) and delete, or the invitation to rate. */
function MyRatingCard({
  item,
  type,
  rating,
  userId,
  onDelete,
}: {
  item: Item;
  type: Schema;
  rating?: Rating;
  userId: number;
  onDelete: (rating: Rating) => Promise<void>;
}) {
  const { t, i18n } = useTranslation();
  const typeLabel = localized(type.display_name, i18n.language);
  return (
    <Section title={t('myRating')}>
      {rating ? (
        <>
          <div className="flex items-center gap-2">
            <RatingStars grade={rating.grade} variant="personal" />
            <Badge variant="outline" className="border-personal text-personal">
              {formatGrade(i18n.language, rating.grade)}
            </Badge>
            <Button asChild variant="ghost" size="icon" className="ml-auto">
              <Link
                to="/rating/edit/$ratingId"
                params={{ ratingId: String(rating.ID) }}
                aria-label={t('editRating')}
                title={t('editRating')}
              >
                <Pencil />
              </Link>
            </Button>
            <ShareRating rating={rating} myId={userId} />
            <DeleteRating rating={rating} onDelete={onDelete} />
          </div>
          <p className={rating.note ? 'whitespace-pre-wrap' : 'text-muted-foreground italic'}>
            {rating.note || t('noNotesAdded')}
          </p>
        </>
      ) : (
        <div className="flex flex-col items-center gap-3 text-center">
          <p className="font-semibold">{t('haventRatedYet', { itemName: item.name })}</p>
          <p className="text-sm text-muted-foreground">{t('addRatingToBuild')}</p>
          <Button asChild>
            <Link
              to="/rating/create/$itemType/$itemId"
              params={{ itemType: type.name, itemId: String(item.id) }}
            >
              {t('rateThisItem', { itemType: typeLabel })}
            </Link>
          </Button>
        </div>
      )}
    </Section>
  );
}

/** DET-09: ratings by other users shared with the viewer. */
function Recommendations({ name, ratings }: { name: string; ratings: Rating[] }) {
  const { t, i18n } = useTranslation();
  return (
    <Section title={t('recommendations')}>
      {ratings.length === 0 ? (
        <div className="text-center">
          <p className="font-semibold">{t('noSharedRatings')}</p>
          <p className="text-sm text-muted-foreground">
            {t('noSharedRatingsMessage', { itemName: name })}
          </p>
        </div>
      ) : (
        ratings.map((r) => {
          const author = r.user.display_name.trim() || t('anonymousUser');
          return (
            <div key={r.ID} className="flex gap-3">
              <Avatar>
                <AvatarFallback>{initials({ display_name: author, full_name: '' })}</AvatarFallback>
              </Avatar>
              <div className="min-w-0 flex-1">
                <p className="truncate font-semibold">{author}</p>
                <div className="flex items-center gap-2">
                  <RatingStars grade={r.grade} size={16} variant="recommendation" />
                  <Badge variant="outline" className="border-recommendation text-recommendation">
                    {formatGrade(i18n.language, r.grade)}
                  </Badge>
                </div>
                {r.note && <p className="mt-1 whitespace-pre-wrap text-sm">{r.note}</p>}
              </div>
            </div>
          );
        })
      )}
    </Section>
  );
}

/**
 * DET-03..09. Header (name, badge, owner-only edit, D-09), field rows in schema order, image, description,
 * then the community, my-rating and recommendation cards. `ratings` are the viewer's ratings of this item.
 */
export function ItemDetail({
  item,
  schema,
  userId,
  stats,
  statsLoading,
  ratings,
  onDeleteRating,
}: {
  item: Item;
  schema: Schema;
  userId: number;
  stats?: Stats;
  statsLoading?: boolean;
  ratings: { mine?: Rating; others: Rating[] };
  onDeleteRating: (rating: Rating) => Promise<void>;
}) {
  const { t, i18n } = useTranslation();
  const { badge, rows } = itemDisplay(schema, item, i18n.language);
  const description = typeof item.description === 'string' ? item.description.trim() : '';
  const fieldType = (key: string) => schema.fields.find((f) => f.key === key)?.field_type ?? 'text';
  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
      <div className="lg:sticky lg:top-24 lg:self-start">
        {item.image_url ? (
          <ImageLightbox
            src={item.image_url}
            alt={item.name}
            className="aspect-[4/3] max-h-80 w-full border object-cover lg:max-h-none"
          />
        ) : (
          <ItemThumb
            icon={schema.icon}
            color={schema.color}
            className="aspect-[4/3] h-auto max-h-80 rounded-lg border lg:max-h-none"
          />
        )}
      </div>
      <div className="flex min-w-0 flex-col gap-6">
        <header className="flex items-start gap-2">
          <div className="min-w-0 flex-1">
            <h2 className="font-serif text-3xl leading-tight break-words">{item.name}</h2>
            {badge !== undefined && (
              <Badge variant="secondary" className="mt-2">
                <Value value={badge} />
              </Badge>
            )}
          </div>
          {item.user_id === userId && (
            <Button asChild variant="ghost" size="icon">
              <Link
                to="/items/$itemType/edit/$itemId"
                params={{ itemType: schema.name, itemId: String(item.id) }}
                aria-label={t('editItemTooltip')}
                title={t('editItemTooltip')}
              >
                <Pencil />
              </Link>
            </Button>
          )}
        </header>
        {rows.length > 0 && (
          <div className="grid gap-x-6 gap-y-4 sm:grid-cols-2">
            {rows.map((row) => {
              const Icon = FIELD_ICON[fieldType(row.key)] ?? Type;
              return (
                <div key={row.key} className="flex items-start gap-3">
                  <Icon className="mt-0.5 size-5 shrink-0 text-muted-foreground" aria-hidden />
                  <div className="min-w-0">
                    <p className="text-sm text-muted-foreground">{row.label}</p>
                    <p className="break-words">
                      <Value value={row.value} />
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        )}
        {description !== '' && (
          <div>
            <h3 className="mb-2 text-sm font-medium text-muted-foreground">{t('description')}</h3>
            <p className="whitespace-pre-wrap">{description}</p>
          </div>
        )}
        <CommunityCard name={item.name} stats={stats} loading={statsLoading} />
        <MyRatingCard
          item={item}
          type={schema}
          rating={ratings.mine}
          userId={userId}
          onDelete={onDeleteRating}
        />
        <Recommendations name={item.name} ratings={ratings.others} />
      </div>
    </div>
  );
}

/** DET-01/02/11: loads the item, community stats and viewer ratings; the refresh button refetches all three (no cache). */
export function ItemDetailPage({ itemType, itemId }: { itemType: string; itemId: string }) {
  const { t, i18n } = useTranslation();
  const id = Number(itemId);
  const parent = { to: '/items/$itemType', params: { itemType } } as const;
  const goBack = useBack(parent);
  const schemas = useSchemas();
  const item = useItem(itemType, id);
  const stats = useCommunityStats(id);
  const viewer = useViewerRatings();
  const me = $api.useQuery('get', '/api/user/me');
  const { remove } = useRatingMutations();
  const user = me.data;
  const schema = schemas.data?.schemas?.find((s) => s.name === itemType);
  const refreshing = item.isFetching || stats.isFetching || viewer.isFetching;
  const refresh = () => Promise.all([item.refetch(), stats.refetch(), viewer.refetch()]);

  // As on mobile: a failed background refetch keeps the page, only a failure with no data is an error.
  const failed =
    (schemas.isError && !schemas.data) ||
    (item.isError && !item.data && (item.error as Partial<ItemError>).status !== 404) ||
    (me.isError && !user) ||
    (viewer.isError && !viewer.data);
  const notFound =
    (item.error as Partial<ItemError> | null)?.status === 404 ||
    (!!schemas.data && !schema?.is_active);

  // D-24: always show the result; the mutation refreshes the viewer ratings behind the card.
  const deleteRating = async (rating: Rating) => {
    try {
      await remove.mutateAsync({ id: rating.ID, item_id: rating.item_id });
      notify.success(t('ratingDeleted'));
    } catch (e) {
      notify.error(t(failureKey(e, 'couldNotDeleteRating')));
    }
  };

  let body: ReactNode;
  if (notFound) {
    // DET-01, DET-11, D-05: a missing item, or an unknown or inactive type, is not a spinner.
    body = <NotFoundPanel message={t('itemNotFound')} onBack={goBack} />;
  } else if (failed) {
    body = (
      <LoadError
        message={t('failedToLoadItem')}
        onRetry={() => {
          schemas.refetch();
          item.refetch();
          me.refetch();
          if (user) viewer.refetch();
        }}
      />
    );
  } else if (!schema || !item.data || !user || !viewer.data) {
    body = <Spinner />;
  } else {
    body = (
      <ItemDetail
        item={item.data}
        schema={schema}
        userId={user.ID}
        stats={stats.data}
        statsLoading={stats.isPending}
        ratings={itemRatings(viewer.data, id, user.ID)}
        onDeleteRating={deleteRating}
      />
    );
  }
  const title = schema
    ? localized(schema.display_name, i18n.language)
    : schemas.data
      ? ''
      : t('loading');

  return (
    <Screen
      title={title}
      back={parent}
      wide
      actions={
        item.data && (
          <Button
            variant="ghost"
            size="icon"
            aria-label={t('refresh')}
            disabled={refreshing}
            onClick={refresh}
          >
            <RefreshCw className={refreshing ? 'animate-spin' : undefined} />
          </Button>
        )
      }
    >
      {body}
    </Screen>
  );
}
