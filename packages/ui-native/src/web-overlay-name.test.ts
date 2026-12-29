import { withWebOverlayName } from './lib/web-overlay-name';

describe('withWebOverlayName', () => {
  it('leaves native props untouched', () => {
    const props = { 'aria-label': 'Grade scale', children: null };
    expect(withWebOverlayName('dialog', props)).toBe(props);
  });
});
