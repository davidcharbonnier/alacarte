import { typeName } from '@alacarte/domain';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Pressable } from 'react-native';
import { Icon } from '../../../components/icon';
import { ItemTabs } from '../../../components/item-tabs';
import { Screen } from '../../../components/screen';
import { StatePanel } from '../../../components/state-panel';
import { TypeSwitcher } from '../../../components/type-switcher';
import { $api } from '../../../lib/api';
import { STALE_TIME } from '../../../lib/items';
import { cause } from '../../../lib/request-error';
import { activeSchemas } from '../../../lib/schemas';
import { spacing, useTheme } from '../../../theme';

/** Item list of a type (section 8): header with back arrow and type switcher, then the All / My list tabs. */
export default function ItemList() {
  const { t } = useTranslation();
  const theme = useTheme();
  const router = useRouter();
  const { itemType } = useLocalSearchParams<{ itemType: string }>();
  const { data, error, isError, refetch } = $api.useQuery(
    'get',
    '/api/schemas',
    {},
    { staleTime: STALE_TIME },
  );
  const active = data ? activeSchemas(data.schemas) : undefined;
  // Unknown or inactive type: no schema here (LIST-03).
  const schema = active?.find((s) => s.name === itemType);
  const known = data?.schemas?.find((s) => s.name === itemType);
  const label = known ? typeName(known.name, known.display_name, t) : itemType;

  let body: React.ReactNode;
  if (!active) {
    body = isError ? (
      <StatePanel
        error
        icon="error-outline"
        title={t('failedToLoadItemTypes')}
        message={cause(t, error)}
        action={{ label: t('retry'), onPress: () => refetch() }}
      />
    ) : (
      <ActivityIndicator
        testID="items-spinner"
        size="large"
        color={theme.primary}
        style={{ padding: spacing.md }}
      />
    );
  } else if (!schema) {
    body = <StatePanel icon="lock" title={t('comingSoon', { itemType: label })} />;
  } else {
    body = <ItemTabs key={schema.name} schema={schema} />;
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
