import { Chip } from '@alacarte/ui/components/chip';
import { ColorPicker } from '@alacarte/ui/components/color-picker';
import { IconPicker } from '@alacarte/ui/components/icon-picker';
import { Label } from '@alacarte/ui/components/label';
import { iconLabel, TYPE_COLORS, TYPE_ICONS, TypeIcon } from '@alacarte/ui/components/type-icon';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';

const meta = { title: 'Components/Item types' } satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

export const TypeIcons: Story = {
  render: () => (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap gap-3">
        {Object.keys(TYPE_COLORS).map((color) => (
          <TypeIcon key={color} icon="wine" color={color} tile />
        ))}
      </div>
      <div className="flex flex-wrap gap-3">
        {Object.keys(TYPE_ICONS).map((icon) => (
          <TypeIcon key={icon} icon={icon} color="juniper" />
        ))}
        <TypeIcon icon="legacy-name" color="#E67E22" />
      </div>
    </div>
  ),
};

export const Pickers: Story = {
  render: function Render() {
    const [icon, setIcon] = useState('wine');
    const [color, setColor] = useState('claret');
    return (
      <div className="flex max-w-sm flex-col gap-4">
        <div className="flex flex-col gap-2">
          <Label htmlFor="story-icon">Icon</Label>
          <IconPicker
            id="story-icon"
            value={icon}
            onValueChange={setIcon}
            color={color}
            labels={{
              placeholder: 'Choose an icon',
              title: 'Choose icon',
              search: 'Search icons',
              grid: 'Icons',
              empty: (query) => `No icon matches “${query}”.`,
              icon: iconLabel,
            }}
          />
        </div>
        <div className="flex flex-col gap-2">
          <Label id="story-color">Colour</Label>
          <ColorPicker
            aria-labelledby="story-color"
            value={color}
            onValueChange={setColor}
            icon={icon}
            labels={{ color: iconLabel, light: 'Light theme', dark: 'Dark theme' }}
          />
        </div>
      </div>
    );
  },
};

export const Chips: Story = {
  render: function Render() {
    const [on, setOn] = useState(['name']);
    return (
      <div className="flex flex-wrap gap-2">
        {['name', 'region', 'vintage'].map((k) => (
          <Chip
            key={k}
            pressed={on.includes(k)}
            onClick={() => setOn((s) => (s.includes(k) ? s.filter((x) => x !== k) : [...s, k]))}
          >
            {k}
          </Chip>
        ))}
      </div>
    );
  },
};
