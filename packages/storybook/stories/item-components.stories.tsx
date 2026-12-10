import { Button } from '@alacarte/ui/components/button';
import { ItemCard } from '@alacarte/ui/components/item-card';
import { ItemThumb } from '@alacarte/ui/components/item-thumb';
import { RatingBadge } from '@alacarte/ui/components/rating-badge';
import { StarInput } from '@alacarte/ui/components/star-input';
import { StarRating } from '@alacarte/ui/components/star-rating';
import { StatePanel } from '@alacarte/ui/components/state-panel';
import { TypeBadge } from '@alacarte/ui/components/type-badge';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { Bookmark, CircleAlert, SearchX } from 'lucide-react';
import { useState } from 'react';

const meta = { title: 'Components/Items' } satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

export const Stars: Story = {
  render: function Render() {
    const [grade, setGrade] = useState(3.5);
    return (
      <div className="flex flex-col gap-4">
        <div className="flex flex-col gap-1">
          <StarRating grade={4.5} label="4.5/5" />
          <StarRating grade={3} tone="personal" label="3.0/5" />
          <StarRating grade={2.5} tone="recommendation" size={16} label="2.5/5" />
          <StarRating grade={4} tone="community" size={24} label="4.0/5" />
        </div>
        <StarInput value={grade} onChange={setGrade} label="Your rating" />
        <p className="text-sm text-muted-foreground">Press or drag, or use the arrow keys.</p>
      </div>
    );
  },
};

export const Badges: Story = {
  render: () => (
    <div className="flex flex-wrap items-center gap-3">
      <RatingBadge variant="personal" value="4.5" label="Your rating" />
      <RatingBadge variant="recommendation" value="2" label="Recommended by 2 friends" />
      <RatingBadge variant="community" value="4.2 (18)" label="Community rating" />
      <RatingBadge variant="community" value="0" label="Community rating" empty />
      <TypeBadge icon="wine" color="claret">
        Wine
      </TypeBadge>
      <TypeBadge icon="martini" color="juniper">
        Gin
      </TypeBadge>
      <TypeBadge icon="coffee" color="roast">
        Coffee
      </TypeBadge>
    </div>
  ),
};

export const Thumbs: Story = {
  render: () => (
    <div className="flex items-center gap-4">
      <ItemThumb size={60} icon="wine" color="claret" className="rounded-lg" />
      <ItemThumb size={96} icon="coffee" color="roast" className="rounded-lg" />
      <ItemThumb size={60} icon="legacy-name" color="#E67E22" className="rounded-lg" />
    </div>
  ),
};

const rating = (
  <div className="flex flex-col items-end gap-1">
    <RatingBadge variant="personal" value="4.5" label="Your rating" />
    <RatingBadge variant="recommendation" value="2" label="Recommended by 2 friends" />
  </div>
);

export const ListCards: Story = {
  render: () => (
    <div className="flex max-w-xl flex-col gap-3">
      <ItemCard
        name="Chianti Classico"
        badge="Red"
        subtitle="Tuscany, Italy"
        icon="wine"
        color="claret"
        aside={rating}
        href="#chianti"
      />
      <ItemCard
        name="Plymouth"
        subtitle="Devon, England"
        icon="martini"
        color="juniper"
        aside={<RatingBadge variant="community" value="4.0 (6)" label="Community rating" />}
        href="#plymouth"
      />
    </div>
  ),
};

export const GridCards: Story = {
  render: () => (
    <div className="grid grid-cols-[repeat(auto-fill,minmax(14rem,1fr))] gap-4">
      {['Chianti Classico', 'Barolo', 'Sancerre', 'Rioja Reserva'].map((name) => (
        <ItemCard
          key={name}
          variant="grid"
          name={name}
          badge="Red"
          subtitle="Italy"
          icon="wine"
          color="claret"
          aside={rating}
          href={`#${name}`}
        />
      ))}
    </div>
  ),
};

export const States: Story = {
  render: () => (
    <div className="grid gap-4 md:grid-cols-3">
      <StatePanel
        icon={Bookmark}
        title="Your list is empty"
        message="Rate wines to build it."
        action={<Button>Explore wines</Button>}
      />
      <StatePanel
        icon={SearchX}
        title="No results"
        message="Adjust the search or the filters."
        action={<Button>Clear all filters</Button>}
      />
      <StatePanel
        error
        icon={CircleAlert}
        title="Could not load the items"
        action={<Button>Try again</Button>}
      />
    </div>
  ),
};
