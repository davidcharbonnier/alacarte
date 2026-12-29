import { Checkbox } from '@alacarte/ui-native/components/checkbox';
import { Input } from '@alacarte/ui-native/components/input';
import { Label } from '@alacarte/ui-native/components/label';
import { RadioGroup, RadioGroupItem } from '@alacarte/ui-native/components/radio-group';
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from '@alacarte/ui-native/components/select';
import { Switch } from '@alacarte/ui-native/components/switch';
import { Text } from '@alacarte/ui-native/components/text';
import { Textarea } from '@alacarte/ui-native/components/textarea';
import type { Meta, StoryObj } from '@storybook/react-native-web-vite';
import { useState } from 'react';
import { View } from 'react-native';
import { expect, screen, userEvent, waitFor } from 'storybook/test';

const meta = { title: 'Components/Forms' } satisfies Meta;
export default meta;

export const Fields: StoryObj = {
  render: () => (
    <View className="max-w-sm gap-4">
      <View className="gap-2">
        <Label nativeID="name">Name</Label>
        <Input aria-labelledby="name" placeholder="Comté 24 months" />
      </View>
      <View className="gap-2">
        <Label nativeID="notes">Tasting notes</Label>
        <Textarea aria-labelledby="notes" placeholder="Nutty, a little sweet, long finish" />
      </View>
      <View className="gap-2">
        <Label nativeID="disabled">Disabled</Label>
        <Input aria-labelledby="disabled" value="Read only" editable={false} />
      </View>
    </View>
  ),
};

function Choices() {
  const [organic, setOrganic] = useState(true);
  const [shared, setShared] = useState(false);
  const [size, setSize] = useState('bottle');
  return (
    <View className="max-w-sm gap-6">
      <View className="flex-row items-center gap-3">
        <Checkbox aria-labelledby="organic" checked={organic} onCheckedChange={setOrganic} />
        <Label nativeID="organic" onPress={() => setOrganic(!organic)}>
          Organic
        </Label>
      </View>
      <View className="flex-row items-center gap-3">
        <Switch aria-label="Share with friends" checked={shared} onCheckedChange={setShared} />
        <Text>Share with friends</Text>
      </View>
      <RadioGroup value={size} onValueChange={setSize}>
        {['glass', 'bottle', 'magnum'].map((v) => (
          <View key={v} className="flex-row items-center gap-3">
            <RadioGroupItem aria-label={v} value={v} />
            <Text>{v}</Text>
          </View>
        ))}
      </RadioGroup>
    </View>
  );
}

export const Choice: StoryObj = { render: () => <Choices /> };

export const SelectField: StoryObj = {
  // Opened, so axe checks the list too.
  play: async () => {
    const trigger = screen.getByRole('button', { name: /Country/ });
    const open = async () => {
      await userEvent.click(trigger);
      await expect(await screen.findByRole('option', { name: 'Italy' })).toBeVisible();
    };
    await open();
    // Focus still returns to the trigger, which is out of the tab order only while open.
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(trigger).toHaveFocus());
    await expect(trigger).toHaveAttribute('tabindex', '0');
    await open();
  },
  render: () => (
    <View className="max-w-sm gap-2">
      <Label nativeID="country">Country</Label>
      <Select>
        {/* The name is the field label plus the visible value. */}
        <SelectTrigger aria-labelledby="country country-value">
          <SelectValue id="country-value" placeholder="Pick one" />
        </SelectTrigger>
        <SelectContent aria-labelledby="country">
          <SelectGroup>
            <SelectLabel>Country</SelectLabel>
            <SelectItem value="fr" label="France" />
            <SelectItem value="it" label="Italy" />
            <SelectItem value="ch" label="Switzerland" />
          </SelectGroup>
        </SelectContent>
      </Select>
    </View>
  ),
};
