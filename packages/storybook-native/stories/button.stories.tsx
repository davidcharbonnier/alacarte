import { Button } from '@alacarte/ui-native/components/button';
import { Text } from '@alacarte/ui-native/components/text';
import type { Meta, StoryObj } from '@storybook/react-native-web-vite';
import { View } from 'react-native';

const meta = { title: 'Components/Button', component: Button } satisfies Meta<typeof Button>;
export default meta;

export const Variants: StoryObj = {
  render: () => (
    <View className="gap-3">
      {(['default', 'secondary', 'outline', 'ghost', 'link', 'destructive'] as const).map((v) => (
        <Button key={v} variant={v}>
          <Text>{v}</Text>
        </Button>
      ))}
    </View>
  ),
};

export const Sizes: StoryObj = {
  render: () => (
    <View className="items-start gap-3">
      {(['sm', 'default', 'lg'] as const).map((s) => (
        <Button key={s} size={s}>
          <Text>Size {s}</Text>
        </Button>
      ))}
    </View>
  ),
};

export const Disabled: StoryObj = {
  render: () => (
    <View className="items-start gap-3">
      <Button disabled>
        <Text>Save rating</Text>
      </Button>
      <Button variant="destructive" disabled>
        <Text>Delete rating</Text>
      </Button>
    </View>
  ),
};
