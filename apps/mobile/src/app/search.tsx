import { Icon } from '@alacarte/ui-native/components/icon';
import { Input } from '@alacarte/ui-native/components/input';
import { PageHeader } from '@alacarte/ui-native/components/page-header';
import { StatePanel } from '@alacarte/ui-native/components/state-panel';
import { useRouter } from 'expo-router';
import SearchIcon from 'lucide-react-native/icons/search';
import X from 'lucide-react-native/icons/x';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, View } from 'react-native';
import { CrossTypeFeed } from '../components/cross-type-feed';
import { CommunityBadge } from '../components/item-card';
import { Screen } from '../components/screen';
import { $api } from '../lib/api';
import { SEARCH_DEBOUNCE } from '../lib/item-filters';
import { nextPage, PAGE_SIZE, STALE_TIME } from '../lib/items';

/** Cross-type search (`GET /api/search`): every active type at once, by name and text values. */
export default function Search() {
  const { t } = useTranslation();
  const router = useRouter();
  const [text, setText] = useState('');
  const [debounced, setDebounced] = useState('');
  useEffect(() => {
    const next = text.trim();
    // An emptied box applies at once, as in the type lists (FIL-01), and forgets the old query.
    if (next === '') return setDebounced('');
    const id = setTimeout(() => setDebounced(next), SEARCH_DEBOUNCE);
    return () => clearTimeout(id);
  }, [text]);
  const q = text.trim() === '' ? '' : debounced;
  // A blank `q` is a 400, so it is never sent.
  const query = $api.useInfiniteQuery(
    'get',
    '/api/search',
    { params: { query: { q, per_page: PAGE_SIZE } } },
    {
      pageParamName: 'page',
      initialPageParam: 1,
      getNextPageParam: nextPage,
      staleTime: STALE_TIME,
      enabled: q !== '',
    },
  );
  return (
    <Screen fullBleed>
      <PageHeader
        className="px-2"
        title={t('search')}
        onBack={() => (router.canGoBack() ? router.back() : router.replace('/browse'))}
        backLabel={t('back')}
      />
      <View className="justify-center px-4">
        <Input
          accessibilityLabel={t('searchAllTypes')}
          placeholder={t('searchAllTypes')}
          value={text}
          onChangeText={setText}
          autoFocus
          autoCorrect={false}
          returnKeyType="search"
          className="pl-10 pr-11"
        />
        {/* Icon only reads size and color classes: position it through a wrapper. */}
        <View pointerEvents="none" className="absolute inset-y-0 left-7 justify-center">
          <Icon as={SearchIcon} className="text-muted-foreground size-5" />
        </View>
        {text !== '' && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('clearSearch')}
            hitSlop={6}
            onPress={() => setText('')}
            className="absolute right-4 size-11 items-center justify-center"
          >
            <Icon as={X} className="text-muted-foreground size-5" />
          </Pressable>
        )}
      </View>
      {q === '' ? (
        <StatePanel illustration="search" title={t('searchAllTypes')} body={t('searchPrompt')} />
      ) : (
        <CrossTypeFeed
          // A new query starts at the top, not at the previous list's scroll offset.
          key={q}
          query={query}
          summary
          aside={({ item }) => <CommunityBadge itemId={item.id} />}
          empty={
            <StatePanel
              illustration="search"
              title={t('noResultsFound')}
              body={t('searchNoResultsBody')}
            />
          }
        />
      )}
    </Screen>
  );
}
