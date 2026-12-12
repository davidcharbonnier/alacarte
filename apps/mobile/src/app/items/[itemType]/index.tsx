import { localized } from '@alacarte/domain';
import { Button } from '@alacarte/ui-native/components/button';
import { PageHeader } from '@alacarte/ui-native/components/page-header';
import { StatePanel } from '@alacarte/ui-native/components/state-panel';
import { Text } from '@alacarte/ui-native/components/text';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator } from 'react-native';
import { ItemTabs } from '../../../components/item-tabs';
import { Screen } from '../../../components/screen';
import { TypeSwitcher } from '../../../components/type-switcher';
import { $api } from '../../../lib/api';
import { STALE_TIME } from '../../../lib/items';
import { cause } from '../../../lib/request-error';
import { activeSchemas } from '../../../lib/schemas';

/** Item list of a type (section 8): header with back arrow and type switcher, then the All / My list tabs. */
export default function ItemList() {
  const { t, i18n } = useTranslation();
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
  const label = known ? localized(known.display_name, i18n.language) : itemType;

  let body: React.ReactNode;
  if (!active) {
    body = isError ? (
      <StatePanel
        error
        illustration="error"
        title={t('failedToLoadItemTypes')}
        body={cause(t, error)}
        action={
          <Button onPress={() => refetch()}>
            <Text>{t('retry')}</Text>
          </Button>
        }
      />
    ) : (
      <ActivityIndicator
        testID="items-spinner"
        size="large"
        colorClassName="accent-primary"
        className="p-4"
      />
    );
  } else if (!schema) {
    body = <StatePanel illustration="notebook" title={t('comingSoon', { itemType: label })} />;
  } else {
    body = <ItemTabs key={schema.name} schema={schema} />;
  }

  return (
    <Screen fullBleed>
      <PageHeader
        className="px-2"
        onBack={() => router.replace('/home')}
        backLabel={t('backToHub')}
        title={
          <TypeSwitcher
            title={label}
            schema={schema}
            schemas={active ?? []}
            onSelect={(name) =>
              router.replace({ pathname: '/items/[itemType]', params: { itemType: name } })
            }
          />
        }
      />
      {body}
    </Screen>
  );
}
