import {
  failureKey,
  initials,
  otherViewerCount,
  privacySummary,
  sharedRatings,
  sharedRecipients,
} from '@alacarte/domain';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@alacarte/ui/components/alert-dialog';
import { Avatar, AvatarFallback, AvatarImage } from '@alacarte/ui/components/avatar';
import { buttonVariants } from '@alacarte/ui/components/button';
import { Card, CardContent } from '@alacarte/ui/components/card';
import { Chip } from '@alacarte/ui/components/chip';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@alacarte/ui/components/dialog';
import { Label } from '@alacarte/ui/components/label';
import { StatePanel } from '@alacarte/ui/components/state-panel';
import { Switch } from '@alacarte/ui/components/switch';
import { ChevronRight, Lock, LockKeyhole, Star, UserMinus, Users } from 'lucide-react';
import { type ReactNode, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Screen } from '../components/screen';
import { ShareRating } from '../components/share-dialog';
import { LoadError, Spinner } from '../components/status';
import { $api } from '../lib/api';
import { typeChips, usePrivacyActions } from '../lib/privacy';
import { formatGrade, useViewerRatings } from '../lib/ratings';
import { typeName, useSchemas } from '../lib/schemas';
import { notify } from '../lib/toast';

type Recipient = ReturnType<typeof sharedRecipients>[number];

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-2">
      <h2 className="text-sm font-semibold text-primary">{title}</h2>
      {children}
    </section>
  );
}

/** Card row that is a button; stays a button while `busy` (disabled, `aria-busy`). */
function ActionRow({
  icon,
  label,
  detail,
  busy,
  onClick,
}: {
  icon: ReactNode;
  label: string;
  detail: string;
  busy: boolean;
  onClick: () => void;
}) {
  return (
    <Card>
      <button
        type="button"
        disabled={busy}
        aria-busy={busy}
        className="flex w-full items-center gap-3 rounded-xl p-4 text-left text-muted-foreground hover:bg-muted disabled:cursor-not-allowed disabled:opacity-50"
        onClick={onClick}
      >
        {icon}
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="text-foreground">{label}</span>
          <span className="text-sm">{detail}</span>
        </span>
        <ChevronRight className="size-4" />
      </button>
    </Card>
  );
}

/**
 * Privacy page (section 15, PRIV-01..10): sharing summary, discoverable switch, bulk actions and
 * per-rating share management. Everything is derived from the viewer ratings, whose `item` and
 * `viewers` are populated (D-05, #116): no item or user is fetched one by one.
 */
export function PrivacyPage() {
  const { t, i18n } = useTranslation();
  const user = $api.useQuery('get', '/api/user/me');
  const viewer = useViewerRatings();
  const schemas = useSchemas();
  const { discoverable, makeAllPrivate, unshareUser } = usePrivacyActions();
  const [dialog, setDialog] = useState<'private' | 'people' | null>(null);
  // `removing` keeps the person after the confirm closes, so the name does not flip while it fades out.
  const [removing, setRemoving] = useState<Recipient | null>(null);
  const [removeOpen, setRemoveOpen] = useState(false);
  const [type, setType] = useState<number | null>(null);
  const busy = makeAllPrivate.isPending || unshareUser.isPending;
  const screen = (body: ReactNode) => (
    <Screen title={t('privacySettings')} back={{ to: '/settings' }}>
      {body}
    </Screen>
  );

  if (viewer.isError && !viewer.data) {
    return screen(
      <LoadError message={t('failedToLoadRatings')} onRetry={() => viewer.refetch()} />,
    );
  }
  if (!user.data || !viewer.data) return screen(<Spinner />);

  const userId = user.data.ID;
  const ratings = viewer.data;
  const shared = sharedRatings(ratings, userId);
  const summary = privacySummary(ratings, userId);
  const recipients = sharedRecipients(ratings, userId);
  const nameOf = (id: number) => {
    const s = schemas.data?.schemas?.find((x) => x.id === id);
    return s && typeName(s.name, s.display_name, t);
  };
  // PRIV-07: one chip per item type, only when there is a choice to make.
  const chips = typeChips(shared, nameOf);
  const active = chips.some((c) => c.id === type) ? type : null; // the chip's type may be gone after a change
  const shown = shared.filter((r) => active === null || r.item.schema_id === active);

  async function toggleDiscoverable(value: boolean) {
    try {
      await discoverable.mutateAsync(value);
      notify.success(
        t(value ? 'discoverabilityEnabled' : 'discoverabilityDisabledWithExplanation'),
      );
    } catch (e) {
      notify.error(t(failureKey(e, 'errorUpdatingSettings')));
    }
  }

  async function confirmMakeAllPrivate() {
    const id = notify.loading(t('makingRatingsPrivate'));
    try {
      await makeAllPrivate.mutateAsync();
      notify.success(t('allRatingsMadePrivate'), id);
    } catch (e) {
      notify.error(t(failureKey(e, 'errorMakingRatingsPrivate')), id);
    }
  }

  async function confirmRemove(person: Recipient) {
    const userName = person.name || t('anonymousUser');
    const id = notify.loading(t('removingUserFromShares', { userName }));
    try {
      const { ratings_affected } = await unshareUser.mutateAsync(person.id);
      notify.success(t('userRemovedFromShares', { userName, count: ratings_affected }), id);
    } catch (e) {
      notify.error(t(failureKey(e, 'errorRemovingUserFromShares')), id);
    }
  }

  return screen(
    <div className="flex flex-col gap-6">
      <Section title={t('privacyOverview')}>
        <Card>
          <CardContent className="flex flex-col gap-1 p-4">
            <p className="font-semibold">{t('yourSharingActivity')}</p>
            <p className="text-muted-foreground">
              {t('sharedRatingsCount', { count: summary.sharedRatings })}
            </p>
            <p className="text-muted-foreground">
              {t('recipientsCount', { count: summary.recipients })}
            </p>
          </CardContent>
        </Card>
      </Section>

      <Section title={t('discoverySettings')}>
        <Card>
          <CardContent className="flex items-center gap-4 p-4">
            <div className="min-w-0 flex-1">
              <Label htmlFor="discoverable" className="font-semibold">
                {t('discoverableForSharing')}
              </Label>
              <p className="text-sm text-muted-foreground">{t('discoverableDescription')}</p>
            </div>
            {/* Controlled by the cached user: it moves only once the PATCH has answered. */}
            <Switch
              id="discoverable"
              checked={user.data.discoverable}
              disabled={discoverable.isPending}
              onCheckedChange={toggleDiscoverable}
            />
          </CardContent>
        </Card>
      </Section>

      {shared.length === 0 ? (
        <StatePanel
          icon={LockKeyhole}
          title={t('noSharedRatingsYet')}
          message={t('noSharedRatingsExplanation')}
        />
      ) : (
        <>
          <Section title={t('bulkPrivacyActions')}>
            <ActionRow
              icon={<Lock className="size-5" />}
              label={t('makeAllRatingsPrivate')}
              detail={t('makeAllRatingsPrivateDescription')}
              busy={busy}
              onClick={() => setDialog('private')}
            />
            <ActionRow
              icon={<UserMinus className="size-5" />}
              label={t('removePersonFromAllShares')}
              detail={t('removePersonFromAllSharesDescription')}
              busy={busy}
              onClick={() => setDialog('people')}
            />
          </Section>

          <Section title={t('manageIndividualShares')}>
            {chips.length > 1 && (
              <div className="flex flex-wrap gap-2">
                <Chip pressed={active === null} onClick={() => setType(null)}>
                  {`${t('allFilterOption')} (${shared.length})`}
                </Chip>
                {chips.map((c) => (
                  <Chip key={c.id} pressed={active === c.id} onClick={() => setType(c.id)}>
                    {`${c.name} (${c.count})`}
                  </Chip>
                ))}
              </div>
            )}
            {shown.map((r) => {
              const name = r.item.name || `${t('item')} #${r.item_id}`;
              const count = otherViewerCount(r, userId);
              const kind = nameOf(r.item.schema_id);
              return (
                <Card key={r.ID}>
                  <CardContent className="flex items-center gap-3 p-4">
                    <div className="flex min-w-0 flex-1 flex-col gap-1">
                      <p className="line-clamp-2 font-bold">{name}</p>
                      <p className="flex items-center gap-2 text-sm">
                        <Star className="size-4 text-personal" aria-hidden />
                        <span className="font-semibold text-personal">
                          {formatGrade(i18n.language, r.grade)}
                        </span>
                        {kind && <span className="text-muted-foreground">{kind}</span>}
                      </p>
                      <p className="text-sm text-muted-foreground">
                        {t('sharedWithCount', { count })}
                      </p>
                    </div>
                    <ShareRating
                      rating={r}
                      myId={userId}
                      disabled={busy}
                      label={`${t('manageSharingForRating')}: ${name}`}
                    />
                  </CardContent>
                </Card>
              );
            })}
          </Section>
        </>
      )}

      <AlertDialog open={dialog === 'private'} onOpenChange={(o) => !o && setDialog(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t('makeAllRatingsPrivate')}</AlertDialogTitle>
            <AlertDialogDescription>
              {t('makeAllPrivateWarning', { count: summary.sharedRatings })}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <p className="rounded-md bg-muted p-3 text-sm">{t('makeAllPrivateConsequences')}</p>
          <AlertDialogFooter>
            <AlertDialogCancel>{t('cancel')}</AlertDialogCancel>
            <AlertDialogAction
              className={buttonVariants({ variant: 'destructive' })}
              onClick={() => void confirmMakeAllPrivate()}
            >
              {t('makeAllRatingsPrivate')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <Dialog open={dialog === 'people'} onOpenChange={(o) => !o && setDialog(null)}>
        <DialogContent closeLabel={t('close')}>
          <DialogHeader>
            <DialogTitle>{t('removePersonFromAllShares')}</DialogTitle>
            <DialogDescription>{t('selectPersonToRemove')}</DialogDescription>
          </DialogHeader>
          {recipients.length === 0 ? (
            <StatePanel icon={Users} title={t('noRecipientsToRemove')} />
          ) : (
            <ul className="flex max-h-80 flex-col overflow-y-auto">
              {recipients.map((p) => {
                const name = p.name || t('anonymousUser');
                return (
                  <li key={p.id}>
                    <button
                      type="button"
                      aria-label={name}
                      className="flex w-full items-center gap-3 rounded-md py-2 text-left hover:bg-muted"
                      onClick={() => {
                        setDialog(null);
                        setRemoving(p);
                        setRemoveOpen(true);
                      }}
                    >
                      <Avatar aria-hidden className="size-9 bg-secondary">
                        {p.avatar ? (
                          <AvatarImage src={p.avatar} alt="" />
                        ) : (
                          <AvatarFallback>
                            {initials({ display_name: p.name, full_name: '' })}
                          </AvatarFallback>
                        )}
                      </Avatar>
                      <span className="flex min-w-0 flex-1 flex-col">
                        <span className="truncate">{name}</span>
                        <span className="text-sm text-muted-foreground">
                          {t('sharedRatingsWithUser', { count: p.count })}
                        </span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </DialogContent>
      </Dialog>

      <AlertDialog open={removeOpen} onOpenChange={setRemoveOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t('removeUserFromShares')}</AlertDialogTitle>
            <AlertDialogDescription>
              {t('removeUserWarning', { userName: removing?.name || t('anonymousUser') })}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t('cancel')}</AlertDialogCancel>
            <AlertDialogAction
              className={buttonVariants({ variant: 'destructive' })}
              onClick={() => removing && void confirmRemove(removing)}
            >
              {t('removeUser')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>,
  );
}
