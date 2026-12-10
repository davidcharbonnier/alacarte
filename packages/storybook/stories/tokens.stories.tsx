import typeColors from '@alacarte/tokens/type-colors.json';
import type { Meta, StoryObj } from '@storybook/react-vite';
import type * as React from 'react';

// Literal class names: Tailwind only generates what it can read.
const surfaces = [
  ['background', 'bg-background text-foreground'],
  ['card', 'bg-card text-card-foreground'],
  ['muted', 'bg-muted text-muted-foreground'],
  ['secondary', 'bg-secondary text-secondary-foreground'],
  ['primary', 'bg-primary text-primary-foreground'],
  ['accent', 'bg-accent text-accent-foreground'],
  ['accent-soft', 'bg-accent-soft text-accent-soft-foreground'],
  ['destructive', 'bg-destructive text-destructive-foreground'],
  ['success', 'bg-success text-success-foreground'],
  ['warning', 'bg-warning text-warning-foreground'],
  ['info', 'bg-info text-info-foreground'],
] as const;

const ratings = [
  ['personal', 'text-personal'],
  ['recommendation', 'text-recommendation'],
  ['community', 'text-community'],
] as const;

function Palette() {
  return (
    <div className="flex flex-col gap-8">
      <section className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
        {surfaces.map(([name, classes]) => (
          <div key={name} className={`rounded-lg border p-4 ${classes}`}>
            <p className="font-semibold">{name}</p>
            <p className="text-sm">Aa 4.5:1</p>
          </div>
        ))}
      </section>
      <section className="flex flex-wrap gap-6">
        {ratings.map(([name, classes]) => (
          <p key={name} className={`font-semibold ${classes}`}>
            {name}
          </p>
        ))}
        <p className="rounded-lg border border-input px-3 py-1">input outline</p>
        <p className="rounded-lg border-2 border-ring px-3 py-1">ring</p>
      </section>
      <section>
        <h2 className="mb-3 text-xl">Type colours</h2>
        <ul className="flex flex-wrap gap-3">
          {Object.entries(typeColors).map(([name, v]) => (
            <li key={name} className="rounded-lg border bg-card px-3 py-2 text-sm">
              <span
                className="font-semibold text-(--light) dark:text-(--dark)"
                style={{ '--light': v.light, '--dark': v.dark } as React.CSSProperties}
              >
                {name}
              </span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

function Typography() {
  return (
    <div className="flex max-w-2xl flex-col gap-4">
      <h1 className="text-4xl font-semibold">Tasting notebook</h1>
      <h2 className="text-2xl font-semibold">Fraunces for headings</h2>
      <h3 className="text-xl font-medium">A third level of heading</h3>
      <p>
        Figtree for body and interface text. Keep a note of what you tasted, who you shared it with
        and how it scored.
      </p>
      <p className="text-sm text-muted-foreground">Secondary text, 4.5:1 on the page.</p>
      <p className="tabular-nums">Tabular figures: 1 111 · 4,5 / 5 · 12 rated of 340</p>
    </div>
  );
}

const meta = { title: 'Foundations/Tokens' } satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

export const Colours: Story = { render: () => <Palette /> };
export const Type: Story = { render: () => <Typography /> };
