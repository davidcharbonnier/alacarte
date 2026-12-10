import drawings from '@alacarte/tokens/illustrations.json';
import { COLOR_CLASS, ILLUSTRATIONS } from './components/illustration';

describe('Illustration', () => {
  it('has a class for every theme token the drawings use', () => {
    const slots = Object.values(drawings.illustrations).flatMap((d) =>
      (d.shapes as { fill?: string; stroke?: string }[]).flatMap((s) => [s.fill, s.stroke]),
    );
    for (const slot of new Set(slots)) {
      if (slot && slot !== 'type') expect(COLOR_CLASS).toHaveProperty(slot);
    }
  });

  it('draws the six illustrations', () => {
    expect([...ILLUSTRATIONS].sort()).toEqual([
      'error',
      'glass',
      'notebook',
      'offline',
      'plate',
      'search',
    ]);
  });
});
