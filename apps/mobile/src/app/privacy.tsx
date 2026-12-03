import {
  otherViewerCount,
  privacySummary,
  sharedRatings,
  sharedRecipients,
  typeName,
} from '@alacarte/domain';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Pressable, ScrollView, Switch, Text, View } from 'react-native';
import { Avatar } from '../components/avatar';
import { Card } from '../components/card';
import { ConfirmDialog } from '../components/confirm-dialog';
import { Icon } from '../components/icon';
import { Chip } from '../components/item-filter-bar';
import { Row, Section } from '../components/row';
import { Screen } from '../components/screen';
import { ShareDialog } from '../components/share-dialog';
import { StatePanel } from '../components/state-panel';
import { useToast } from '../components/toast';
import { $api } from '../lib/api';
import { i18n } from '../lib/i18n';
import { STALE_TIME } from '../lib/items';
import { usePrivacyActions } from '../lib/privacy';
import { formatGrade, useViewerRatings } from '../lib/ratings';
import { cause, failureMessage } from '../lib/request-error';
import { spacing, useTheme } from '../theme';

type Recipient = ReturnType<typeof sharedRecipients>[number];

/**
 * Privacy screen (section 15, PRIV-01..10): sharing summary, discoverable switch, bulk actions and
 * per-rating share management. Everything is derived from the viewer ratings, whose `item` and
 * `viewers` are populated (D-05, #116): no item or user is fetched one by one.
 */
export default function Privacy() {
  const { t } = useTranslation();
  const theme = useTheme();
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
  const back = () => (router.canGoBack() ? router.back() : router.replace('/settings'));
  const header = (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
      <Pressable accessibilityRole="button" accessibilityLabel={t('back')} onPress={back}>
        <Icon name="arrow-back" />
      </Pressable>
      <Text
        accessibilityRole="header"
        style={{ color: theme.foreground, fontSize: 24, fontWeight: '600' }}
      >
        {t('privacySettings')}
      </Text>
    </View>
  );

  if (isError) {
    return (
      <Screen>
        {header}
        <StatePanel
          error
          icon="error-outline"
          title={t('failedToLoadRatings')}
          message={cause(t, user.error, query.error)}
          action={{ label: t('tryAgain'), onPress: retry }}
        />
      </Screen>
    );
  }
  if (!user.data || !query.data) {
    return (
      <Screen>
        {header}
        <ActivityIndicator size="large" color={theme.primary} style={{ padding: spacing.md }} />
      </Screen>
    );
  }

  const shared = sharedRatings(ratings, userId);
  const summary = privacySummary(ratings, userId);
  const recipients = sharedRecipients(ratings, userId);
  const nameOf = (id: number) => {
    const s = schemas.data?.schemas?.find((x) => x.id === id);
    return s && typeName(s.name, s.display_name, t);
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
      <ScrollView contentContainerStyle={{ gap: spacing.lg, paddingBottom: spacing.xl }}>
        {header}

        <Section title={t('privacyOverview')}>
          <Card>
            <Text style={{ color: theme.foreground, fontWeight: '600' }}>
              {t('yourSharingActivity')}
            </Text>
            <Text style={{ color: theme.mutedForeground }}>
              {t('sharedRatingsCount', { count: summary.sharedRatings })}
            </Text>
            <Text style={{ color: theme.mutedForeground }}>
              {t('recipientsCount', { count: summary.recipients })}
            </Text>
          </Card>
        </Section>

        <Section title={t('discoverySettings')}>
          <Card>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
              <View style={{ flex: 1 }}>
                <Text style={{ color: theme.foreground, fontWeight: '600' }}>
                  {t('discoverableForSharing')}
                </Text>
                <Text style={{ color: theme.mutedForeground }}>{t('discoverableDescription')}</Text>
              </View>
              <Switch
                accessibilityLabel={t('discoverableForSharing')}
                value={user.data.discoverable}
                disabled={discoverable.isPending}
                onValueChange={toggleDiscoverable}
                trackColor={{ true: theme.primary }}
              />
            </View>
          </Card>
        </Section>

        {shared.length === 0 ? (
          <StatePanel
            icon="lock-outline"
            title={t('noSharedRatingsYet')}
            message={t('noSharedRatingsExplanation')}
          />
        ) : (
          <>
            <Section title={t('bulkPrivacyActions')}>
              <Row
                icon="lock"
                label={t('makeAllRatingsPrivate')}
                detail={t('makeAllRatingsPrivateDescription')}
                busy={busy}
                onPress={() => setDialog('private')}
              />
              <Row
                icon="person-remove"
                label={t('removePersonFromAllShares')}
                detail={t('removePersonFromAllSharesDescription')}
                busy={busy}
                onPress={() => setDialog('people')}
              />
            </Section>

            <Section title={t('manageIndividualShares')}>
              {types.length > 1 && (
                <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                  <View style={{ flexDirection: 'row', gap: spacing.sm }}>
                    <Chip
                      label={`${t('allFilterOption')} (${shared.length})`}
                      selected={active === null}
                      onPress={() => setType(null)}
                    />
                    {types.map((id) => (
                      <Chip
                        key={id}
                        label={`${nameOf(id)} (${shared.filter((r) => r.item.schema_id === id).length})`}
                        selected={active === id}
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
                  <Card key={r.ID}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
                      <View style={{ flex: 1, gap: spacing.xs }}>
                        <Text
                          numberOfLines={2}
                          style={{ color: theme.foreground, fontWeight: '700' }}
                        >
                          {name}
                        </Text>
                        <View
                          style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}
                        >
                          <Icon name="star" size={16} color={theme.personal} />
                          <Text style={{ color: theme.personal, fontWeight: '600' }}>
                            {formatGrade(r.grade, i18n.language)}
                          </Text>
                          {nameOf(r.item.schema_id) ? (
                            <Text style={{ color: theme.mutedForeground }}>
                              {nameOf(r.item.schema_id)}
                            </Text>
                          ) : null}
                        </View>
                        <Text style={{ color: theme.mutedForeground }}>
                          {t('sharedWithCount', { count })}
                        </Text>
                      </View>
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={`${t('manageSharingForRating')}: ${name}`}
                        accessibilityState={{ disabled: busy }}
                        disabled={busy}
                        onPress={() => setManaging(r.ID)}
                      >
                        <Icon name="share" color={theme.primary} />
                      </Pressable>
                    </View>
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
        <Text style={{ color: theme.mutedForeground }}>{t('makeAllPrivateConsequences')}</Text>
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
          <StatePanel icon="people-outline" title={t('noRecipientsToRemove')} />
        ) : (
          <ScrollView style={{ maxHeight: 320 }}>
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
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: spacing.md,
                    paddingVertical: spacing.sm,
                  }}
                >
                  <Avatar name={name} uri={p.avatar} size={36} />
                  <View style={{ flex: 1 }}>
                    <Text style={{ color: theme.foreground }}>{name}</Text>
                    <Text style={{ color: theme.mutedForeground }}>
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
