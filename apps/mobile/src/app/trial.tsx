import { View } from 'react-native';
import { Uniwind, useUniwind } from 'uniwind';
import { Button } from '../components/ui/button';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '../components/ui/dialog';
import { Text } from '../components/ui/text';

// Trial only (ds.7, #266): proves Uniwind + Reusables on the release APK, unguarded so no sign-in is needed.
// Reach it with `adb shell am start -a android.intent.action.VIEW -d alacarte://trial`. Not localized; ds.8/ds.9 delete it.
const MODES = ['light', 'system', 'dark'] as const;

export default function Trial() {
  const { theme, hasAdaptiveThemes } = useUniwind();
  const active = hasAdaptiveThemes ? 'system' : theme;
  return (
    <View className="bg-background flex-1 justify-center gap-6 p-6">
      <View className="gap-1">
        <Text variant="h3">Uniwind trial</Text>
        <Text variant="muted">Tokens from packages/tokens/theme.css, theme: {active}</Text>
      </View>
      <View className="flex-row gap-2" accessibilityRole="radiogroup">
        {MODES.map((mode) => (
          <Button
            key={mode}
            size="lg"
            className="flex-1"
            variant={mode === active ? 'default' : 'outline'}
            accessibilityState={{ selected: mode === active }}
            onPress={() => Uniwind.setTheme(mode)}
          >
            <Text>{mode}</Text>
          </Button>
        ))}
      </View>
      <View className="gap-2">
        <Button size="lg" variant="secondary">
          <Text>Secondary</Text>
        </Button>
        <Button size="lg" variant="destructive" disabled>
          <Text>Destructive, disabled</Text>
        </Button>
      </View>
      <Dialog>
        <DialogTrigger asChild>
          <Button size="lg" variant="outline">
            <Text>Open dialog</Text>
          </Button>
        </DialogTrigger>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Share this rating?</DialogTitle>
            <DialogDescription>
              The person you pick will see your grade and notes. You can unshare at any time.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <DialogClose asChild>
              <Button size="lg" variant="outline">
                <Text>Cancel</Text>
              </Button>
            </DialogClose>
            <DialogClose asChild>
              <Button size="lg">
                <Text>Share</Text>
              </Button>
            </DialogClose>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </View>
  );
}
