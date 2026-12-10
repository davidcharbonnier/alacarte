import { AppShell, type ShellItem } from '@alacarte/ui/components/app-shell';
import { Avatar, AvatarFallback } from '@alacarte/ui/components/avatar';
import { Button } from '@alacarte/ui/components/button';
import { Input } from '@alacarte/ui/components/input';
import { ItemCard } from '@alacarte/ui/components/item-card';
import { PageHeader } from '@alacarte/ui/components/page-header';
import { RatingBadge } from '@alacarte/ui/components/rating-badge';
import { TypeIcon } from '@alacarte/ui/components/type-icon';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { Compass, House, Plus, Search, User } from 'lucide-react';

const meta = {
  title: 'Components/App shell',
  parameters: {
    layout: 'fullscreen',
    viewport: {
      options: {
        phone: { name: 'Phone', styles: { width: '390px', height: '800px' } },
        rail: { name: 'Rail (tablet)', styles: { width: '1024px', height: '768px' } },
        sidebar: { name: 'Sidebar (desktop)', styles: { width: '1440px', height: '900px' } },
      },
    },
  },
} satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

const home: ShellItem = {
  id: 'home',
  label: 'Home',
  href: '#home',
  icon: <House className="size-5" />,
  active: true,
};
const browse: ShellItem = {
  id: 'browse',
  label: 'Browse',
  href: '#browse',
  icon: <Compass className="size-5" />,
};
const profile: ShellItem = {
  id: 'profile',
  label: 'Profile',
  href: '#profile',
  icon: <User className="size-5" />,
};
const types: ShellItem[] = [
  ['wine', 'Wine', 'wine', 'claret'],
  ['gin', 'Gin', 'martini', 'juniper'],
  ['coffee', 'Coffee', 'coffee', 'roast'],
].map(([id, label, icon, color]) => ({
  id,
  label,
  href: `#${id}`,
  icon: <TypeIcon icon={icon} color={color} />,
}));

function Shell() {
  return (
    <AppShell
      brand="À la carte"
      items={[home]}
      types={types}
      typesLabel="Item types"
      footerItems={[profile]}
      tabs={[home, browse, profile]}
      navLabel="Main navigation"
      tabsLabel="Main navigation"
      skipLabel="Skip to content"
      search={
        <search className="relative block max-w-md">
          <Search
            aria-hidden
            className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
          />
          <Input
            type="search"
            aria-label="Search wines by name"
            placeholder="Search wines by name"
            className="px-9"
          />
        </search>
      }
      actions={
        <Button variant="ghost" size="icon" aria-label="Account">
          <Avatar aria-hidden className="size-8 bg-secondary">
            <AvatarFallback>
              <User className="size-4" />
            </AvatarFallback>
          </Avatar>
        </Button>
      }
      aside={
        <div className="flex flex-col gap-3">
          <h2 className="text-lg font-semibold">Privacy</h2>
          <p className="text-sm text-muted-foreground">You shared 4 ratings with 2 people.</p>
          <Button variant="outline">
            <Plus /> Rate something new
          </Button>
        </div>
      }
    >
      <div className="mx-auto flex max-w-5xl flex-col gap-4">
        <PageHeader
          title="Wine"
          onBack={() => {}}
          backLabel="Back to home"
          actions={
            <Button size="icon" aria-label="Add wine">
              <Plus />
            </Button>
          }
        />
        <div className="grid grid-cols-[repeat(auto-fill,minmax(14rem,1fr))] gap-4">
          {['Chianti Classico', 'Barolo', 'Sancerre', 'Rioja Reserva'].map((name) => (
            <ItemCard
              key={name}
              variant="grid"
              name={name}
              subtitle="Italy"
              icon="wine"
              color="claret"
              aside={<RatingBadge variant="personal" value="4.5" label="Your rating" />}
              href={`#${name}`}
            />
          ))}
        </div>
      </div>
    </AppShell>
  );
}

/** From 1280 px: labelled sidebar, top bar, main column and right column. */
export const Sidebar: Story = {
  render: () => <Shell />,
  globals: { viewport: { value: 'sidebar', isRotated: false } },
};

/** 768-1279 px: 64 px icon rail with tooltips, no right column. */
export const Rail: Story = {
  render: () => <Shell />,
  globals: { viewport: { value: 'rail', isRotated: false } },
};

/** Below 768 px: three bottom tabs. */
export const BottomTabs: Story = {
  render: () => <Shell />,
  globals: { viewport: { value: 'phone', isRotated: false } },
};
