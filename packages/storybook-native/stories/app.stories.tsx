import { BottomTabBar } from '@alacarte/ui-native/components/bottom-tab-bar';
import { Button } from '@alacarte/ui-native/components/button';
import { FilterBar } from '@alacarte/ui-native/components/filter-bar';
import { FilterChip } from '@alacarte/ui-native/components/filter-chip';
import { ILLUSTRATIONS, Illustration } from '@alacarte/ui-native/components/illustration';
import { ItemCard } from '@alacarte/ui-native/components/item-card';
import { ItemThumb } from '@alacarte/ui-native/components/item-thumb';
import { LogoMark } from '@alacarte/ui-native/components/logo-mark';
import { PageHeader } from '@alacarte/ui-native/components/page-header';
import { RatingBadge } from '@alacarte/ui-native/components/rating-badge';
import { ShareSheet } from '@alacarte/ui-native/components/share-sheet';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from '@alacarte/ui-native/components/sheet';
import { StarInput } from '@alacarte/ui-native/components/star-input';
import { StarRating } from '@alacarte/ui-native/components/star-rating';
import { StatePanel } from '@alacarte/ui-native/components/state-panel';
import { Text } from '@alacarte/ui-native/components/text';
import { Toast } from '@alacarte/ui-native/components/toast';
import { TypeBadge } from '@alacarte/ui-native/components/type-badge';
import { TypeIcon } from '@alacarte/ui-native/components/type-icon';
import type { Meta, StoryObj } from '@storybook/react-native-web-vite';
import Compass from 'lucide-react-native/icons/compass';
import House from 'lucide-react-native/icons/house';
import UserRound from 'lucide-react-native/icons/user-round';
import { useState } from 'react';
import { View } from 'react-native';

const meta = { title: 'Components/App' } satisfies Meta;
export default meta;

export const TypeIcons: StoryObj = {
  render: () => (
    <View className="gap-4">
      <View className="flex-row flex-wrap items-center gap-3">
        {['wine', 'beer', 'cheese', 'coffee', 'cake', 'unknown-name'].map((icon, i) => (
          <TypeIcon key={icon} icon={icon} color={`type-${(i % 6) + 1}`} size={24} tile />
        ))}
      </View>
      <View className="flex-row flex-wrap gap-2">
        <TypeBadge icon="wine" color="type-1" label="Wine" />
        <TypeBadge icon="cheese" color="type-3" label="Cheese" />
        <TypeBadge label="Unknown type" />
      </View>
      <LogoMark />
    </View>
  ),
};

export const Ratings: StoryObj = {
  render: () => (
    <View className="gap-3">
      <View className="flex-row items-center gap-2">
        <StarRating grade={4.5} variant="personal" />
        <Text className="text-personal font-semibold">4.5</Text>
      </View>
      <View className="flex-row items-center gap-2">
        <StarRating grade={3} variant="community" />
        <Text className="text-community font-semibold">3.0</Text>
      </View>
      <View className="flex-row items-center gap-2">
        <StarRating grade={0.5} variant="recommendation" size={16} />
        <Text className="text-recommendation font-semibold">0.5</Text>
      </View>
      <View className="flex-row gap-4">
        <RatingBadge variant="personal" value="4.5" label="My rating" />
        <RatingBadge variant="recommendation" value="3.5" label="Shared with me" />
        <RatingBadge variant="community" value="4.1" label="Community average" />
        <RatingBadge variant="community" value="0" label="Community average" empty />
      </View>
    </View>
  ),
};

export const ItemCards: StoryObj = {
  render: () => (
    <View className="max-w-md gap-3">
      <ItemCard
        icon="wine"
        color="type-1"
        name="Domaine des Tourelles, Syrah 2019"
        badge="Red, 13.5%"
        subtitle="Added by Camille"
        aside={<RatingBadge variant="personal" value="4.5" label="My rating" />}
        onPress={() => {}}
      />
      <ItemCard
        icon="cheese"
        color="type-3"
        name="Comté 24 months"
        aside={<RatingBadge variant="community" value="4.1" label="Community average" />}
        onPress={() => {}}
      />
      <View className="flex-row gap-3">
        <ItemThumb size={60} icon="coffee" color="roast" />
        <View className="size-24">
          <ItemThumb icon="wine" color="claret" />
        </View>
      </View>
    </View>
  ),
};

export const Filters: StoryObj = {
  render: function Render() {
    const [q, setQ] = useState('');
    const [open, setOpen] = useState(true);
    const [picked, setPicked] = useState<string | null>('Red');
    return (
      <View className="max-w-md">
        <FilterBar
          search={q}
          onSearchChange={setQ}
          searchLabel="Search by name"
          clearSearchLabel="Clear search"
          toggleLabel="Filters"
          count={picked ? 1 : 0}
          expanded={open}
          onExpandedChange={setOpen}
          clearAllLabel="Clear all"
          onClearAll={picked ? () => setPicked(null) : undefined}
        >
          {['Red', 'White', 'Rosé'].map((c) => (
            <FilterChip key={c} label={c} pressed={picked === c} onPress={() => setPicked(c)} />
          ))}
        </FilterBar>
      </View>
    );
  },
};

export const States: StoryObj = {
  render: () => (
    <View className="max-w-md gap-4">
      <StatePanel
        illustration="search"
        typeIcon="wine"
        typeColor="claret"
        title="Nothing matches"
        body="Try another name or clear the filters."
        action={
          <Button variant="outline">
            <Text>Clear filters</Text>
          </Button>
        }
      />
      <Toast kind="success" message="Rating saved" />
      <Toast
        kind="error"
        message="Could not save. Check your connection."
        onDismiss={() => {}}
        dismissLabel="Dismiss"
      />
      <Toast kind="warning" message="Item saved, but the photo upload failed" />
      <Toast kind="info" message="Link copied" />
      <Toast kind="loading" message="Making ratings private…" />
    </View>
  ),
};

/** Decorative drawings on theme tokens: the same six with and without an item type's icon and colour. */
export const Illustrations: StoryObj = {
  render: () => (
    <View className="gap-6">
      {[
        { icon: undefined, color: undefined },
        { icon: 'wine', color: 'claret' },
        { icon: 'coffee', color: 'roast' },
      ].map(({ icon, color }) => (
        <View key={`${icon}`} className="flex-row flex-wrap items-end gap-6">
          {ILLUSTRATIONS.map((name) => (
            <Illustration key={name} name={name} icon={icon} color={color} />
          ))}
        </View>
      ))}
    </View>
  ),
};

export const Navigation: StoryObj = {
  render: function Render() {
    const [tab, setTab] = useState('home');
    const tabs = [
      { key: 'home', label: 'Home', icon: House },
      { key: 'browse', label: 'Browse', icon: Compass },
      { key: 'profile', label: 'Profile', icon: UserRound },
    ].map((t) => ({ ...t, active: t.key === tab, onPress: () => setTab(t.key) }));
    return (
      <View className="max-w-md gap-4">
        <PageHeader title="Wine" onBack={() => {}} backLabel="Back" />
        <BottomTabBar tabs={tabs} />
      </View>
    );
  },
};

export const SheetStory: StoryObj = {
  name: 'Sheet',
  render: () => (
    <Sheet>
      <SheetTrigger asChild>
        <Button variant="outline">
          <Text>Choose a type</Text>
        </Button>
      </SheetTrigger>
      <SheetContent>
        <SheetHeader>
          <SheetTitle>Item types</SheetTitle>
          <SheetDescription>Pick what you want to browse.</SheetDescription>
        </SheetHeader>
        <Button variant="ghost">
          <Text>Wine</Text>
        </Button>
        <Button variant="ghost">
          <Text>Cheese</Text>
        </Button>
      </SheetContent>
    </Sheet>
  ),
};

export const StarInputStory: StoryObj = {
  name: 'StarInput',
  render: function Render() {
    const [grade, setGrade] = useState(3.5);
    return (
      <View className="gap-4">
        <StarInput value={grade} onChange={setGrade} label="Your rating" />
        <StarInput value={2} onChange={() => {}} label="Locked rating" disabled />
      </View>
    );
  },
};

export const ShareSheetStory: StoryObj = {
  name: 'ShareSheet',
  render: function Render() {
    const [open, setOpen] = useState(true);
    const [selected, setSelected] = useState([1]);
    return (
      <ShareSheet
        open={open}
        onOpenChange={setOpen}
        trigger={
          <Button variant="outline">
            <Text>Share rating</Text>
          </Button>
        }
        title="Share with"
        description="Choose who can see this rating."
        users={[
          { id: 1, name: 'Camille Martin', initials: 'CM' },
          { id: 2, name: 'Sam Roy', initials: 'SR' },
        ]}
        selected={selected}
        onToggle={(id) =>
          setSelected((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]))
        }
        changed
        onSave={() => setOpen(false)}
        onCancel={() => setOpen(false)}
        saveLabel="Save changes"
        cancelLabel="Cancel"
        makePrivate={{ label: 'Make private', onSelect: () => setSelected([]) }}
        labels={{
          loading: 'Loading people…',
          loadError: 'Could not load people',
          retry: 'Try again',
          empty: 'Nobody to share with yet',
        }}
      />
    );
  },
};
