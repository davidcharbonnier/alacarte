import { localized } from '@alacarte/domain';
import { Button } from '@alacarte/ui-native/components/button';
import { Icon } from '@alacarte/ui-native/components/icon';
import { StatePanel } from '@alacarte/ui-native/components/state-panel';
import { Text } from '@alacarte/ui-native/components/text';
import { TypeIcon } from '@alacarte/ui-native/components/type-icon';
import { useRouter } from 'expo-router';
import ChevronRight from 'lucide-react-native/icons/chevron-right';
import Search from 'lucide-react-native/icons/search';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, ScrollView, View } from 'react-native';
import { Card } from '../../components/card';
import { Screen } from '../../components/screen';
import { $api } from '../../lib/api';
import { rememberTab, STALE_TIME } from '../../lib/items';
import { cause } from '../../lib/request-error';
import { activeSchemas } from '../../lib/schemas';

/** Browse tab: the active item types; a type opens its list (All and My list). */
export default function Browse() {
  const { t, i18n } = useTranslation();
  const router = useRouter();
  const { data, error, isError, refetch } = $api.useQuery(
    'get',
    '/api/schemas',
    {},
    { staleTime: STALE_TIME },
  );
  const schemas = data ? activeSchemas(data.schemas) : undefined;
  return (
    <Screen edges={['top', 'left', 'right']}>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerClassName="grow gap-3 pb-6">
        <Text variant="h3" role="heading" className="text-3xl">
          {t('browse')}
        </Text>
        <Text className="text-muted-foreground">{t('browseHint')}</Text>
        <Button variant="outline" onPress={() => router.push('/search')}>
          <Icon as={Search} className="size-4" />
          <Text>{t('searchAllTypes')}</Text>
        </Button>
        {schemas?.map((s) => (
          <Card
            key={s.name}
            onPress={() => {
              rememberTab(s.name, 'all');
              router.replace({ pathname: '/items/[itemType]', params: { itemType: s.name } });
            }}
          >
            <View className="flex-row items-center gap-4">
              <TypeIcon icon={s.icon} color={s.color} size={24} tile />
              <Text variant="large" className="flex-1">
                {localized(s.display_name, i18n.language)}
              </Text>
              <Icon as={ChevronRight} className="text-muted-foreground" />
            </View>
          </Card>
        ))}
        {schemas?.length === 0 && (
          <StatePanel
            illustration="notebook"
            title={t('moreCategoriesTitle')}
            body={t('moreCategoriesSubtitle')}
          />
        )}
        {!schemas && isError && (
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
        )}
        {!schemas && !isError && <ActivityIndicator size="large" colorClassName="accent-primary" />}
      </ScrollView>
    </Screen>
  );
}
