import { Button } from '@alacarte/ui/components/button';
import { FilterBar } from '@alacarte/ui/components/filter-bar';
import { FilterChip } from '@alacarte/ui/components/filter-chip';
import { ImageLightbox } from '@alacarte/ui/components/image-lightbox';
import { ShareSheet, type ShareUser } from '@alacarte/ui/components/share-sheet';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@alacarte/ui/components/tabs';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { RefreshCw, Share2 } from 'lucide-react';
import { useState } from 'react';

const meta = { title: 'Components/Filters and sharing' } satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

export const Filters: Story = {
  render: function Render() {
    const [search, setSearch] = useState('');
    const [expanded, setExpanded] = useState(true);
    const [region, setRegion] = useState<string>();
    const [photo, setPhoto] = useState(false);
    const count = (region ? 1 : 0) + (photo ? 1 : 0);
    return (
      <div className="max-w-xl">
        <FilterBar
          search={search}
          onSearchChange={setSearch}
          searchLabel="Search wines by name"
          clearSearchLabel="Clear search"
          toggleLabel={`${expanded ? 'Hide filters' : 'Show filters'}${count ? ` (${count})` : ''}`}
          count={count}
          expanded={expanded}
          onExpandedChange={setExpanded}
          clearAllLabel="Clear all filters"
          onClearAll={
            search || count
              ? () => {
                  setSearch('');
                  setRegion(undefined);
                  setPhoto(false);
                }
              : undefined
          }
        >
          <FilterChip
            label="Region"
            value={region}
            aria-haspopup="dialog"
            onClick={() => setRegion(region ? undefined : 'Tuscany')}
          />
          <FilterChip label="With picture" pressed={photo} onClick={() => setPhoto(!photo)} />
        </FilterBar>
      </div>
    );
  },
};

/** From `md` the search box moves to the top bar, so the tabs and the toggle share one row. */
export const FiltersWithTabs: Story = {
  render: function Render() {
    const [search, setSearch] = useState('');
    const [expanded, setExpanded] = useState(false);
    return (
      <div className="max-w-2xl">
        <Tabs defaultValue="all">
          <FilterBar
            search={search}
            onSearchChange={setSearch}
            searchClassName="md:hidden"
            searchLabel="Search wines by name"
            clearSearchLabel="Clear search"
            toggleLabel={expanded ? 'Hide filters' : 'Show filters'}
            expanded={expanded}
            onExpandedChange={setExpanded}
            clearAllLabel="Clear all filters"
            leading={
              <TabsList className="w-full md:w-auto">
                <TabsTrigger value="all" className="flex-1 md:flex-none md:px-6">
                  All
                </TabsTrigger>
                <TabsTrigger value="mine" className="flex-1 md:flex-none md:px-6">
                  My list
                </TabsTrigger>
              </TabsList>
            }
            trailing={
              <Button variant="ghost" size="icon" aria-label="Refresh">
                <RefreshCw />
              </Button>
            }
          >
            <FilterChip label="With picture" />
          </FilterBar>
          {/* A tab points at its panel (`aria-controls`), so each one needs a panel. */}
          <TabsContent value="all">All wines</TabsContent>
          <TabsContent value="mine">Wines on my list</TabsContent>
        </Tabs>
      </div>
    );
  },
};

const users: ShareUser[] = [
  { id: 1, name: 'Ada Lovelace', initials: 'AL' },
  { id: 2, name: 'Grace Hopper', initials: 'GH' },
  { id: 3, name: 'Linus T.', initials: 'LT' },
];

function Sheet({ state }: { state: 'ready' | 'loading' | 'error' | 'empty' }) {
  const [open, setOpen] = useState(true);
  const [selected, setSelected] = useState([1]);
  return (
    <ShareSheet
      open={open}
      onOpenChange={setOpen}
      trigger={
        <Button variant="outline" size="icon" aria-label="Share rating">
          <Share2 />
        </Button>
      }
      title="Share this rating with"
      description="Choose who can see it."
      closeLabel="Close"
      users={state === 'ready' ? users : state === 'empty' ? [] : undefined}
      error={state === 'error'}
      onRetry={() => {}}
      selected={selected}
      onToggle={(id) =>
        setSelected((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]))
      }
      changed={selected.length !== 1}
      onSave={() => setOpen(false)}
      onCancel={() => setOpen(false)}
      saveLabel={selected.length !== 1 ? 'Save changes' : 'No changes'}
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
}

export const ShareSheetReady: Story = { render: () => <Sheet state="ready" /> };
export const ShareSheetLoading: Story = { render: () => <Sheet state="loading" /> };
export const ShareSheetError: Story = { render: () => <Sheet state="error" /> };
export const ShareSheetEmpty: Story = { render: () => <Sheet state="empty" /> };

const PHOTO =
  "data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='600' height='400'><rect width='600' height='400' fill='%23b4441c'/><circle cx='300' cy='200' r='110' fill='%23f6d9c9'/></svg>";

export const Lightbox: Story = {
  render: () => (
    <div className="max-w-sm">
      <ImageLightbox
        src={PHOTO}
        alt="A terracotta plate"
        labels={{ open: 'View image', close: 'Close', zoomIn: 'Zoom in', zoomOut: 'Zoom out' }}
      />
    </div>
  ),
};
