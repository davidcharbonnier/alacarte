import { createI18n } from '@alacarte/i18n';
import { renderToString } from 'react-dom/server';
import { I18nextProvider } from 'react-i18next';
import { describe, expect, it } from 'vitest';
import { RatingForm } from './rating-form';
import { StarInput } from './star-input';

const render = (ui: React.ReactElement, lng: 'en' | 'fr' = 'en') =>
  renderToString(<I18nextProvider i18n={createI18n(lng)}>{ui}</I18nextProvider>);

describe('StarInput (RATE-02)', () => {
  it('is one focusable slider with the grade as value and localized text', () => {
    const out = render(<StarInput value={4.5} onChange={() => {}} />);
    expect(out).toContain('role="slider"');
    expect(out).toContain('tabindex="0"');
    expect(out).toContain('aria-label="Your Rating"');
    expect(out).toContain('aria-valuemin="0"');
    expect(out).toContain('aria-valuemax="5"');
    expect(out).toContain('aria-valuenow="4.5"');
    expect(out).toContain('aria-valuetext="4.5 / 5"');
    expect(render(<StarInput value={4.5} onChange={() => {}} />, 'fr')).toContain('4,5 / 5');
  });
  it('hides the star glyphs from screen readers and leaves the tab order when disabled', () => {
    const out = render(<StarInput value={2} onChange={() => {}} disabled />);
    expect(out).toContain('aria-hidden="true"');
    expect(out).toContain('tabindex="-1"');
    expect(out).toContain('aria-disabled="true"');
  });
});

describe('RatingForm (RATE-03/04/08)', () => {
  const form = (props: Partial<Parameters<typeof RatingForm>[0]> = {}) =>
    render(
      <RatingForm
        initial={{ grade: 0, note: '' }}
        saveLabel="Save Rating"
        onSave={() => {}}
        onCancel={() => {}}
        {...props}
      />,
    );
  const save = (out: string) => out.match(/<button[^>]*type="submit"[^>]*>/)?.[0];

  it('starts create with save disabled and the select-a-rating hint', () => {
    const out = form();
    expect(save(out)).toContain('disabled=""');
    expect(out).toContain('Tap to select rating');
    expect(out).not.toContain('role="alert"');
    expect(out).not.toContain('You have unsaved changes');
  });
  it('shows the grade and enables nothing until something changed on edit', () => {
    const out = form({
      initial: { grade: 3.5, note: 'ok' },
      edit: true,
      saveLabel: 'Save Changes',
    });
    expect(out).toContain('3.5/5');
    expect(out).toContain('>ok</textarea>');
    expect(save(out)).toContain('disabled=""');
    expect(out).not.toContain('You have unsaved changes');
  });
  it('disables everything while saving', () => {
    const out = form({ initial: { grade: 3, note: '' }, busy: true });
    expect(out).toContain('aria-disabled="true"');
    expect(out).toMatch(/<textarea[^>]*disabled=""/);
    expect(save(out)).toContain('disabled=""');
  });
});
