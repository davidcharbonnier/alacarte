import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const drawings = JSON.parse(readFileSync(new URL('./illustrations.json', import.meta.url), 'utf8'));
const theme = readFileSync(new URL('./theme.css', import.meta.url), 'utf8');
const [W, H] = drawings.viewBox;

test('has the six illustrations, each with an icon slot inside the picture', () => {
  assert.deepEqual(Object.keys(drawings.illustrations).sort(), [
    'error',
    'glass',
    'notebook',
    'offline',
    'plate',
    'search',
  ]);
  for (const [name, { slot }] of Object.entries(drawings.illustrations)) {
    assert.ok(slot.x - slot.size / 2 >= 0 && slot.x + slot.size / 2 <= W, `${name} slot x`);
    assert.ok(slot.y - slot.size / 2 >= 0 && slot.y + slot.size / 2 <= H, `${name} slot y`);
  }
});

test('paints only with theme tokens or the type colour slot', () => {
  const tokens = new Set([...theme.matchAll(/^\s+--([\w-]+):/gm)].map((m) => m[1]));
  for (const [name, { shapes }] of Object.entries(drawings.illustrations)) {
    for (const { e, fill, stroke } of shapes) {
      assert.ok(['circle', 'ellipse', 'path'].includes(e), `${name}: element ${e}`);
      for (const slot of [fill, stroke].filter(Boolean)) {
        assert.ok(slot === 'type' || tokens.has(slot), `${name}: unknown colour ${slot}`);
      }
    }
  }
});
