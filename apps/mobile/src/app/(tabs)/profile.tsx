import { initials } from '@alacarte/domain';
import { Text } from '@alacarte/ui-native/components/text';
import { useRouter } from 'expo-router';
import LogOut from 'lucide-react-native/icons/log-out';
import Settings from 'lucide-react-native/icons/settings';
import ShieldCheck from 'lucide-react-native/icons/shield-check';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, View } from 'react-native';
import { Avatar } from '../../components/avatar';
import { ConfirmDialog } from '../../components/confirm-dialog';
import { Row } from '../../components/row';
import { Screen } from '../../components/screen';
import { $api } from '../../lib/api';
import { useAuth } from '../../lib/auth';

/** Profile tab: who is signed in, Settings, Privacy and Sign out (AUTH-12, with the confirmation). */
export default function Profile() {
  const { t } = useTranslation();
  const router = useRouter();
  const { signOut } = useAuth();
  const { data: user } = $api.useQuery('get', '/api/user/me');
  const [confirming, setConfirming] = useState(false);
  const name = user ? user.display_name || user.email : '';
  return (
    <Screen edges={['top', 'left', 'right']}>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerClassName="grow gap-3 pb-6">
        <Text variant="h3" role="heading" className="text-3xl">
          {t('profileLabel')}
        </Text>
        {user ? (
          <View className="flex-row items-center gap-4 py-2">
            <Avatar name={name} uri={user.avatar} initials={initials(user)} size={56} />
            <View className="flex-1">
              <Text variant="large" numberOfLines={1}>
                {name}
              </Text>
              {user.display_name ? (
                <Text numberOfLines={1} className="text-muted-foreground">
                  {user.email}
                </Text>
              ) : null}
            </View>
          </View>
        ) : null}
        <Row icon={Settings} label={t('settings')} onPress={() => router.push('/settings')} />
        <Row
          icon={ShieldCheck}
          label={t('privacySettings')}
          detail={t('learnAboutPrivacy')}
          onPress={() => router.push('/privacy')}
        />
        <Row icon={LogOut} label={t('signOut')} destructive onPress={() => setConfirming(true)} />
      </ScrollView>
      <ConfirmDialog
        visible={confirming}
        title={t('signOut')}
        message={t('signOutConfirmation')}
        confirmLabel={t('signOut')}
        destructive
        onConfirm={() => {
          setConfirming(false);
          void signOut();
        }}
        onCancel={() => setConfirming(false)}
      />
    </Screen>
  );
}
