import { BottomTabBar } from '@alacarte/ui-native/components/bottom-tab-bar';
import { Tabs } from 'expo-router';
import type { LucideIcon } from 'lucide-react-native';
import Compass from 'lucide-react-native/icons/compass';
import House from 'lucide-react-native/icons/house';
import UserRound from 'lucide-react-native/icons/user-round';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

// The three bottom tabs of the plan: Home, Browse, Profile (same information architecture as web).
const TABS: Record<string, { label: string; icon: LucideIcon }> = {
  home: { label: 'home', icon: House },
  browse: { label: 'browse', icon: Compass },
  profile: { label: 'profileLabel', icon: UserRound },
};

export default function TabsLayout() {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  return (
    <Tabs
      screenOptions={{ headerShown: false }}
      tabBar={({ state, navigation }) => (
        <BottomTabBar
          bottomInset={insets.bottom}
          tabs={state.routes.map((route, index) => {
            const active = state.index === index;
            return {
              key: route.key,
              label: t(TABS[route.name].label),
              icon: TABS[route.name].icon,
              active,
              onPress: () => {
                const event = navigation.emit({
                  type: 'tabPress',
                  target: route.key,
                  canPreventDefault: true,
                });
                if (!active && !event.defaultPrevented) navigation.navigate(route.name);
              },
            };
          })}
        />
      )}
    >
      <Tabs.Screen name="home" />
      <Tabs.Screen name="browse" />
      <Tabs.Screen name="profile" />
    </Tabs>
  );
}
