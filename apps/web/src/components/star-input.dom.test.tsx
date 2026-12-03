// @vitest-environment jsdom
import '../test/dom';
import { createI18n } from '@alacarte/i18n';
import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { I18nextProvider } from 'react-i18next';
import { describe, expect, it, vi } from 'vitest';
import { StarInput } from './star-input';

const WIDTH = 100; // jsdom has no layout: the row is 100 px wide at x = 0, so x maps to grade x / 20
const setup = (props: Partial<Parameters<typeof StarInput>[0]> = {}, lng: 'en' | 'fr' = 'en') => {
  const onChange = vi.fn();
  render(
    <I18nextProvider i18n={createI18n(lng)}>
      <StarInput value={2} onChange={onChange} {...props} />
    </I18nextProvider>,
  );
  const slider = screen.getByRole('slider');
  slider.getBoundingClientRect = () => ({ left: 0, width: WIDTH }) as DOMRect;
  return { slider, onChange };
};
const down = (el: Element, clientX: number) => fireEvent.pointerDown(el, { pointerId: 1, clientX });
const move = (el: Element, clientX: number) => fireEvent.pointerMove(el, { pointerId: 1, clientX });

describe('StarInput pointer (RATE-02)', () => {
  it('a press picks the 0.5 step under the pointer', () => {
    const { slider, onChange } = setup();
    down(slider, 10);
    down(slider, 90);
    down(slider, 30.1);
    expect(onChange.mock.calls.map(([g]) => g)).toEqual([0.5, 4.5, 2]);
  });
  it('a press outside the row clamps to 0 and 5', () => {
    const { slider, onChange } = setup();
    down(slider, -30);
    down(slider, 400);
    expect(onChange.mock.calls.map(([g]) => g)).toEqual([0, 5]);
  });
  it('dragging follows the pointer by captured steps, also past the row edge', () => {
    const { slider, onChange } = setup();
    down(slider, 10);
    move(slider, 55);
    move(slider, 140);
    expect(slider.hasPointerCapture(1)).toBe(true);
    expect(onChange.mock.calls.map(([g]) => g)).toEqual([0.5, 3, 5]);
  });
  it('moving without a press does nothing; after release the drag ends', () => {
    const { slider, onChange } = setup();
    move(slider, 50);
    expect(onChange).not.toHaveBeenCalled();
    down(slider, 50);
    slider.releasePointerCapture(1);
    move(slider, 80);
    expect(onChange).toHaveBeenCalledTimes(1);
  });
  it('ignores the pointer when disabled', () => {
    const { slider, onChange } = setup({ disabled: true });
    down(slider, 50);
    move(slider, 80);
    expect(onChange).not.toHaveBeenCalled();
    expect(slider.hasPointerCapture(1)).toBe(false);
  });
});

describe('StarInput keyboard (RATE-02)', () => {
  const press = async (key: string, value: number, disabled = false) => {
    const { slider, onChange } = setup({ value, disabled });
    slider.focus();
    await userEvent.keyboard(`{${key}}`);
    return onChange;
  };
  it.each([
    ['ArrowRight', 2, 2.5],
    ['ArrowUp', 2, 2.5],
    ['ArrowLeft', 2, 1.5],
    ['ArrowDown', 2, 1.5],
    ['PageUp', 2, 3],
    ['PageDown', 2, 1],
    ['Home', 2, 0],
    ['End', 2, 5],
    ['ArrowRight', 5, 5],
    ['ArrowLeft', 0, 0],
    ['PageUp', 4.5, 5],
    ['PageDown', 0.5, 0],
  ])('%s at %s gives %s', async (key, value, next) => {
    expect(await press(key, value)).toHaveBeenCalledWith(next);
  });
  it('other keys are ignored and keep their default', async () => {
    expect(await press('a', 2)).not.toHaveBeenCalled();
  });
  it('is not focusable and ignores keys when disabled', async () => {
    const { slider, onChange } = setup({ disabled: true });
    await userEvent.tab();
    expect(slider).not.toHaveFocus();
    fireEvent.keyDown(slider, { key: 'End' });
    expect(onChange).not.toHaveBeenCalled();
  });
  it('Tab reaches the slider', async () => {
    const { slider } = setup();
    await userEvent.tab();
    expect(slider).toHaveFocus();
  });
});

describe('StarInput accessibility (RATE-02)', () => {
  it('exposes the grade as value and localized text, updated with the prop', () => {
    const { slider } = setup({ value: 4.5 });
    expect(slider).toHaveAttribute('aria-valuenow', '4.5');
    expect(slider).toHaveAttribute('aria-valuetext', '4.5 / 5');
    expect(slider).toHaveAttribute('aria-valuemin', '0');
    expect(slider).toHaveAttribute('aria-valuemax', '5');
  });
  it('uses the decimal comma in French', () => {
    expect(setup({ value: 4.5 }, 'fr').slider).toHaveAttribute('aria-valuetext', '4,5 / 5');
  });
});
