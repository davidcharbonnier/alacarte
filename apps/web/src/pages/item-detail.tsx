import type { components } from '@alacarte/api-client';
import { type DisplayValue, initials, itemDisplay } from '@alacarte/domain';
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
import { Separator } from '@alacarte/ui/components/separator';
import { toast } from '@alacarte/ui/components/sonner';
import { Link } from '@tanstack/react-router';
import {
  Check,
  Circle,
  Hash,
  List,
  type LucideIcon,
  Pencil,
  RefreshCw,
  Share2,
  SquareCheck,
  Trash2,
  Type,
} from 'lucide-react';
import { type ReactNode, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ImageLightbox } from '../components/image-lightbox';
import { RatingStars } from '../components/rating-stars';
import { Screen } from '../components/screen';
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
import { typeName, useSchemas } from '../lib/schemas';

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
              className="size-6"
              color="text-community"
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

/** DET-08: the viewer's own rating with edit, share (disabled stub) and delete, or the invitation to rate. */
function MyRatingCard({
  item,
  type,
  rating,
  onDelete,
}: {
  item: Item;
  type: Schema;
  rating?: Rating;
  onDelete: (rating: Rating) => Promise<void>;
}) {
  const { t, i18n } = useTranslation();
  const typeLabel = typeName(type.name, type.display_name, t);
  return (
    <Section title={t('myRating')}>
      {rating ? (
        <>
          <div className="flex items-center gap-2">
            <RatingStars grade={rating.grade} color="text-personal" />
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
            {/* STUB (#147): the share dialog; the button stays disabled until that slice. */}
            <Button
              variant="ghost"
              size="icon"
              disabled
              aria-label={t('shareRating')}
              title={t('shareRating')}
            >
              <Share2 />
            </Button>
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
                  <RatingStars grade={r.grade} className="size-4" color="text-recommendation" />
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
  const { t } = useTranslation();
  const { badge, rows } = itemDisplay(schema, item);
  const description = typeof item.description === 'string' ? item.description.trim() : '';
  const fieldType = (key: string) => schema.fields.find((f) => f.key === key)?.field_type ?? 'text';
  return (
    <div className="flex flex-col gap-4">
      <Card>
        <CardHeader className="flex-row items-center gap-2">
          <CardTitle className="min-w-0 flex-1 truncate text-xl">{item.name}</CardTitle>
          {badge !== undefined && (
            <Badge variant="secondary">
              <Value value={badge} />
            </Badge>
          )}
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
        </CardHeader>
        <CardContent className="flex flex-col gap-3">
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
          {item.image_url && (
            <>
              <Separator />
              <ImageLightbox src={item.image_url} alt={item.name} />
            </>
          )}
          {description !== '' && (
            <>
              <div className="flex items-center gap-3">
                <span className="text-sm font-medium text-muted-foreground">
                  {t('description')}
                </span>
                <Separator className="flex-1" />
              </div>
              <p className="whitespace-pre-wrap">{description}</p>
            </>
          )}
        </CardContent>
      </Card>
      <CommunityCard name={item.name} stats={stats} loading={statsLoading} />
      <MyRatingCard item={item} type={schema} rating={ratings.mine} onDelete={onDeleteRating} />
      <Recommendations name={item.name} ratings={ratings.others} />
    </div>
  );
}

/** DET-01/02/11: loads the item, community stats and viewer ratings; the refresh button refetches all three (no cache). */
export function ItemDetailPage({ itemType, itemId }: { itemType: string; itemId: string }) {
  const { t } = useTranslation();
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
      toast.success(t('ratingDeleted'));
    } catch {
      toast.error(t('couldNotDeleteRating'));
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
    ? typeName(schema.name, schema.display_name, t)
    : schemas.data
      ? ''
      : t('loading');

  return (
    <Screen
      title={title}
      back={parent}
      avatar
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
