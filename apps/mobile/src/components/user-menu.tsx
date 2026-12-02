import { initials } from '@alacarte/domain';
import { useRouter } from 'expo-router';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Modal, Pressable, Text, useWindowDimensions, View } from 'react-native';
import { $api } from '../lib/api';
import { useAuth } from '../lib/auth';
import { radii, spacing, useTheme } from '../theme';
import { Avatar } from './avatar';
import { ConfirmDialog } from './confirm-dialog';
import { Icon } from './icon';

const WIDTH = 280;

/** Header avatar with the popover menu: profile summary, Settings, Sign out (BAR-01..03, AUTH-12). */
export function UserMenu() {
  const { t } = useTranslation();
  const theme = useTheme();
  const router = useRouter();
  const { signOut } = useAuth();
  const { width: screenWidth } = useWindowDimensions();
  const { data: user } = $api.useQuery('get', '/api/user/me');
  const button = useRef<View>(null);
  const [anchor, setAnchor] = useState<{ x: number; y: number; w: number; h: number } | null>(null);
  const [confirming, setConfirming] = useState(false);
  if (!user) return null;

  const name = user.display_name || user.email;
  const width = Math.min(WIDTH, screenWidth - 2 * spacing.sm);
  const close = () => setAnchor(null);
  const row = (icon: 'settings' | 'logout', label: string, onPress: () => void, color: string) => (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm, padding: spacing.md }}
    >
      <Icon name={icon} size={20} color={color} />
      <Text style={{ color }}>{label}</Text>
    </Pressable>
  );

  return (
    <>
      <Pressable
        ref={button}
        accessibilityRole="button"
        accessibilityLabel={t('userProfile')}
        onPress={() => button.current?.measureInWindow((x, y, w, h) => setAnchor({ x, y, w, h }))}
      >
        <Avatar name={name} uri={user.avatar} initials={initials(user)} size={36} />
      </Pressable>
      <Modal
        transparent
        statusBarTranslucent
        visible={!!anchor}
        animationType="fade"
        onRequestClose={close}
      >
        {/* The scrim covers the avatar too, so tapping it again dismisses (BAR-02). */}
        <Pressable accessible={false} onPress={close} style={{ flex: 1 }}>
          {anchor && (
            <Pressable
              accessible={false}
              style={{
                position: 'absolute',
                top: anchor.y + anchor.h + spacing.xs,
                // Right edge under the avatar, clamped inside the screen.
                left: Math.max(
                  spacing.sm,
                  Math.min(anchor.x + anchor.w - width, screenWidth - width - spacing.sm),
                ),
                width,
                backgroundColor: theme.card,
                borderColor: theme.border,
                borderWidth: 1,
                borderRadius: radii.lg,
                overflow: 'hidden',
              }}
            >
              <View
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: spacing.sm,
                  padding: spacing.md,
                }}
              >
                <Avatar name={name} uri={user.avatar} initials={initials(user)} />
                <View style={{ flex: 1 }}>
                  <Text numberOfLines={1} style={{ color: theme.foreground, fontWeight: '600' }}>
                    {name}
                  </Text>
                  {user.display_name ? (
                    <Text numberOfLines={1} style={{ color: theme.mutedForeground }}>
                      {user.email}
                    </Text>
                  ) : null}
                </View>
              </View>
              <View style={{ height: 1, backgroundColor: theme.border }} />
              {row(
                'settings',
                t('settings'),
                () => {
                  close();
                  router.replace('/settings');
                },
                theme.foreground,
              )}
              {row(
                'logout',
                t('signOut'),
                () => {
                  close();
                  setConfirming(true);
                },
                theme.destructive,
              )}
            </Pressable>
          )}
        </Pressable>
      </Modal>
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
    </>
  );
}
