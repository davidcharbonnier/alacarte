import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import { AllItems } from '../../../components/all-items';
import { Button } from '../../../components/button';
import { Icon } from '../../../components/icon';
import { Screen } from '../../../components/screen';
import { TypeSwitcher } from '../../../components/type-switcher';
import { $api } from '../../../lib/api';
import { STALE_TIME } from '../../../lib/items';
import { activeSchemas } from '../../../lib/schemas';
import { spacing, useTheme } from '../../../theme';

// The screen is full bleed (APP-03): the list pads its own content, the panels pad themselves.
const panel = {
  alignItems: 'center',
  gap: spacing.md,
  padding: spacing.md,
  paddingTop: spacing.xl,
} as const;

/** Item list of a type (section 8): header with back arrow and type switcher, then the All tab. */
export default function ItemList() {
  const { t } = useTranslation();
  const theme = useTheme();
  const router = useRouter();
  const { itemType } = useLocalSearchParams<{ itemType: string }>();
  const { data, isError, refetch } = $api.useQuery(
    'get',
    '/api/schemas',
    {},
    { staleTime: STALE_TIME },
  );
  const active = data ? activeSchemas(data.schemas) : undefined;
  // Unknown or inactive type: no schema here (LIST-03).
  const schema = active?.find((s) => s.name === itemType);
  const known = data?.schemas?.find((s) => s.name === itemType);
  const label = known?.display_name ?? itemType;

  let body: React.ReactNode;
  if (!active) {
    body = isError ? (
      <View style={panel}>
        <Icon name="error-outline" size={64} color={theme.destructive} />
        <Text style={{ color: theme.foreground }}>{t('failedToLoadItemTypes')}</Text>
        <Button label={t('retry')} onPress={() => refetch()} />
      </View>
    ) : (
      <ActivityIndicator
        testID="items-spinner"
        size="large"
        color={theme.primary}
        style={{ padding: spacing.md }}
      />
    );
  } else if (!schema) {
    body = (
      <View style={panel}>
        <Icon name="lock" size={64} color={theme.mutedForeground} />
        <Text style={{ color: theme.foreground, fontSize: 18, fontWeight: '600' }}>
          {t('comingSoon', { itemType: label })}
        </Text>
      </View>
    );
  } else {
    body = <AllItems key={schema.name} schema={schema} />;
  }

  return (
    <Screen fullBleed>
      <Stack.Screen
        options={{
          headerLeft: () => (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('backToHub')}
              onPress={() => router.replace('/home')}
              hitSlop={spacing.sm}
              style={{ marginRight: spacing.md }}
            >
              <Icon name="arrow-back" />
            </Pressable>
          ),
          headerTitle: () => (
            <TypeSwitcher
              title={label}
              schema={schema}
              schemas={active ?? []}
              onSelect={(name) =>
                router.replace({ pathname: '/items/[itemType]', params: { itemType: name } })
              }
            />
          ),
        }}
      />
      {body}
    </Screen>
  );
}
