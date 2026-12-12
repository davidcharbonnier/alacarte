import {
  localized,
  otherViewerCount,
  privacySummary,
  sharedRatings,
  sharedRecipients,
} from '@alacarte/domain';
import { Button } from '@alacarte/ui-native/components/button';
import { Chip } from '@alacarte/ui-native/components/chip';
import { Icon } from '@alacarte/ui-native/components/icon';
import { PageHeader } from '@alacarte/ui-native/components/page-header';
import { StatePanel } from '@alacarte/ui-native/components/state-panel';
import { Switch } from '@alacarte/ui-native/components/switch';
import { Text } from '@alacarte/ui-native/components/text';
import { useRouter } from 'expo-router';
import Lock from 'lucide-react-native/icons/lock';
import Share2 from 'lucide-react-native/icons/share-2';
import Star from 'lucide-react-native/icons/star';
import UserMinus from 'lucide-react-native/icons/user-minus';
import Users from 'lucide-react-native/icons/users';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Pressable, ScrollView, View } from 'react-native';
import { Avatar } from '../components/avatar';
import { Card } from '../components/card';
import { ConfirmDialog } from '../components/confirm-dialog';
import { Row, Section } from '../components/row';
import { Screen } from '../components/screen';
import { ShareDialog } from '../components/share-dialog';
import { useToast } from '../components/toast';
import { $api } from '../lib/api';
import { i18n } from '../lib/i18n';
import { STALE_TIME } from '../lib/items';
import { usePrivacyActions } from '../lib/privacy';
import { formatGrade, useViewerRatings } from '../lib/ratings';
import { cause, failureMessage } from '../lib/request-error';

type Recipient = ReturnType<typeof sharedRecipients>[number];

/**
 * Privacy screen (section 15, PRIV-01..10): sharing summary, discoverable switch, bulk actions and
 * per-rating share management. Everything is derived from the viewer ratings, whose `item` and
 * `viewers` are populated (D-05, #116): no item or user is fetched one by one.
 */
export default function Privacy() {
  const { t } = useTranslation();
  const router = useRouter();
  const toast = useToast();
  const { userId, ratings, user, query, isError, retry } = useViewerRatings();
  const schemas = $api.useQuery('get', '/api/schemas', undefined, { staleTime: STALE_TIME });
  const { discoverable, makeAllPrivate, unshareUser } = usePrivacyActions();
  const [dialog, setDialog] = useState<'private' | 'people' | null>(null);
  // `removing` keeps the person after the confirm closes, so the name does not flip while it fades out.
  const [removing, setRemoving] = useState<Recipient | null>(null);
  const [removeOpen, setRemoveOpen] = useState(false);
  const [managing, setManaging] = useState<number | null>(null);
  const [type, setType] = useState<number | null>(null);

  const busy = makeAllPrivate.isPending || unshareUser.isPending;
  const back = () => (router.canGoBack() ? router.back() : router.replace('/profile'));
  const header = <PageHeader title={t('privacySettings')} onBack={back} backLabel={t('back')} />;

  if (isError) {
    return (
      <Screen>
        {header}
        <StatePanel
          error
          illustration="error"
          title={t('failedToLoadRatings')}
          body={cause(t, user.error, query.error)}
          action={
            <Button onPress={retry}>
              <Text>{t('tryAgain')}</Text>
            </Button>
          }
        />
      </Screen>
    );
  }
  if (!user.data || !query.data) {
    return (
      <Screen>
        {header}
        <ActivityIndicator size="large" colorClassName="accent-primary" className="p-3" />
      </Screen>
    );
  }

  const shared = sharedRatings(ratings, userId);
  const summary = privacySummary(ratings, userId);
  const recipients = sharedRecipients(ratings, userId);
  const nameOf = (id: number) => {
    const s = schemas.data?.schemas?.find((x) => x.id === id);
    return s && localized(s.display_name, i18n.language);
  };
  // PRIV-07: one chip per item type, only when there is a choice to make.
  const types = [...new Set(shared.map((r) => r.item.schema_id))].filter((id) => nameOf(id));
  const active = type !== null && types.includes(type) ? type : null; // the chip's type may be gone after a change
  const shown = shared.filter((r) => active === null || r.item.schema_id === active);
  const managed = ratings.find((r) => r.ID === managing);

  async function toggleDiscoverable(value: boolean) {
    try {
      await discoverable.mutateAsync(value);
      toast.success(t(value ? 'discoverabilityEnabled' : 'discoverabilityDisabledWithExplanation'));
    } catch (e) {
      toast.error(failureMessage(t, e, 'errorUpdatingSettings'));
    }
  }

  async function confirmMakeAllPrivate() {
    setDialog(null);
    toast.loading(t('makingRatingsPrivate'));
    try {
      await makeAllPrivate.mutateAsync();
      toast.success(t('allRatingsMadePrivate'));
    } catch (e) {
      toast.error(failureMessage(t, e, 'errorMakingRatingsPrivate'));
    }
  }

  async function confirmRemove(person: Recipient) {
    const userName = person.name || t('anonymousUser');
    setRemoveOpen(false);
    toast.loading(t('removingUserFromShares', { userName }));
    try {
      const { ratings_affected } = await unshareUser.mutateAsync(person.id);
      toast.success(t('userRemovedFromShares', { userName, count: ratings_affected }));
    } catch (e) {
      toast.error(failureMessage(t, e, 'errorRemovingUserFromShares'));
    }
  }

  return (
    <Screen>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerClassName="gap-6 pb-8">
        {header}

        <Section title={t('privacyOverview')}>
          <Card>
            <Text className="font-semibold">{t('yourSharingActivity')}</Text>
            <Text className="text-muted-foreground">
              {t('sharedRatingsCount', { count: summary.sharedRatings })}
            </Text>
            <Text className="text-muted-foreground">
              {t('recipientsCount', { count: summary.recipients })}
            </Text>
          </Card>
        </Section>

        <Section title={t('discoverySettings')}>
          <Card className="flex-row items-center gap-4">
            <View className="flex-1">
              <Text className="font-semibold">{t('discoverableForSharing')}</Text>
              <Text className="text-muted-foreground">{t('discoverableDescription')}</Text>
            </View>
            <Switch
              accessibilityLabel={t('discoverableForSharing')}
              checked={user.data.discoverable}
              disabled={discoverable.isPending}
              onCheckedChange={toggleDiscoverable}
            />
          </Card>
        </Section>

        {shared.length === 0 ? (
          <StatePanel
            illustration="notebook"
            title={t('noSharedRatingsYet')}
            body={t('noSharedRatingsExplanation')}
          />
        ) : (
          <>
            <Section title={t('bulkPrivacyActions')}>
              <Row
                icon={Lock}
                label={t('makeAllRatingsPrivate')}
                detail={t('makeAllRatingsPrivateDescription')}
                busy={busy}
                onPress={() => setDialog('private')}
              />
              <Row
                icon={UserMinus}
                label={t('removePersonFromAllShares')}
                detail={t('removePersonFromAllSharesDescription')}
                busy={busy}
                onPress={() => setDialog('people')}
              />
            </Section>

            <Section title={t('manageIndividualShares')}>
              {types.length > 1 && (
                <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                  <View className="flex-row gap-2">
                    <Chip
                      label={`${t('allFilterOption')} (${shared.length})`}
                      pressed={active === null}
                      onPress={() => setType(null)}
                    />
                    {types.map((id) => (
                      <Chip
                        key={id}
                        label={`${nameOf(id)} (${shared.filter((r) => r.item.schema_id === id).length})`}
                        pressed={active === id}
                        onPress={() => setType(id)}
                      />
                    ))}
                  </View>
                </ScrollView>
              )}
              {shown.map((r) => {
                const name = r.item.name || `${t('item')} #${r.item_id}`;
                const count = otherViewerCount(r, userId);
                return (
                  <Card key={r.ID} className="flex-row items-center gap-4">
                    <View className="flex-1 gap-1">
                      <Text numberOfLines={2} className="font-bold">
                        {name}
                      </Text>
                      <View className="flex-row items-center gap-2">
                        <Icon as={Star} size={16} className="text-personal" />
                        <Text className="text-personal font-semibold">
                          {formatGrade(r.grade, i18n.language)}
                        </Text>
                        {nameOf(r.item.schema_id) ? (
                          <Text className="text-muted-foreground">{nameOf(r.item.schema_id)}</Text>
                        ) : null}
                      </View>
                      <Text className="text-muted-foreground">
                        {t('sharedWithCount', { count })}
                      </Text>
                    </View>
                    <Button
                      variant="ghost"
                      size="icon"
                      accessibilityLabel={`${t('manageSharingForRating')}: ${name}`}
                      disabled={busy}
                      onPress={() => setManaging(r.ID)}
                    >
                      <Icon as={Share2} className="text-primary" />
                    </Button>
                  </Card>
                );
              })}
            </Section>
          </>
        )}
      </ScrollView>

      <ConfirmDialog
        visible={dialog === 'private'}
        title={t('makeAllRatingsPrivate')}
        message={t('makeAllPrivateWarning', { count: summary.sharedRatings })}
        confirmLabel={t('makeAllRatingsPrivate')}
        destructive
        onConfirm={confirmMakeAllPrivate}
        onCancel={() => setDialog(null)}
      >
        <Text className="text-muted-foreground">{t('makeAllPrivateConsequences')}</Text>
      </ConfirmDialog>

      <ConfirmDialog
        visible={dialog === 'people'}
        title={t('removePersonFromAllShares')}
        message={recipients.length > 0 ? t('selectPersonToRemove') : undefined}
        confirmLabel={t('close')}
        hideCancel
        onConfirm={() => setDialog(null)}
        onCancel={() => setDialog(null)}
      >
        {recipients.length === 0 ? (
          <StatePanel icon={Users} title={t('noRecipientsToRemove')} />
        ) : (
          <ScrollView showsVerticalScrollIndicator={false} className="max-h-80">
            {recipients.map((p) => {
              const name = p.name || t('anonymousUser');
              return (
                <Pressable
                  key={p.id}
                  accessibilityRole="button"
                  accessibilityLabel={name}
                  onPress={() => {
                    setDialog(null);
                    setRemoving(p);
                    setRemoveOpen(true);
                  }}
                  className="min-h-11 flex-row items-center gap-4 py-2"
                >
                  <Avatar name={name} uri={p.avatar} size={36} />
                  <View className="flex-1">
                    <Text>{name}</Text>
                    <Text className="text-muted-foreground">
                      {t('sharedRatingsWithUser', { count: p.count })}
                    </Text>
                  </View>
                </Pressable>
              );
            })}
          </ScrollView>
        )}
      </ConfirmDialog>

      <ConfirmDialog
        visible={removeOpen}
        title={t('removeUserFromShares')}
        message={t('removeUserWarning', { userName: removing?.name || t('anonymousUser') })}
        confirmLabel={t('removeUser')}
        destructive
        onConfirm={() => removing && confirmRemove(removing)}
        onCancel={() => setRemoveOpen(false)}
      />

      {managed && <ShareDialog rating={managed} myId={userId} onClose={() => setManaging(null)} />}
    </Screen>
  );
}
