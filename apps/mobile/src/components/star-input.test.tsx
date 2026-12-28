import { StarInput as UiStarInput } from '@alacarte/ui-native/components/star-input';
import { StarRating } from '@alacarte/ui-native/components/star-rating';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { I18nextProvider } from 'react-i18next';
import { i18n } from '../lib/i18n';
import { starFills } from '../tests/star-fills';
import { StarInput } from './star-input';

jest.mock('../lib/api', () => ({ client: {}, $api: {} }));

const mount = async (value: number, onChange = jest.fn()) => {
  await render(
    <I18nextProvider i18n={i18n}>
      <StarInput value={value} onChange={onChange} />
    </I18nextProvider>,
  );
  return onChange;
};

describe('StarInput', () => {
  it('exposes one adjustable control with the grade as value', async () => {
    await mount(3.5);
    const el = screen.getByLabelText(i18n.t('yourRating'));
    expect(el.props.accessibilityRole).toBe('adjustable');
    expect(el.props.accessibilityValue).toMatchObject({ min: 0, max: 5, now: 3.5 });
  });

  it('steps by 0.5 with the accessibility actions, within 0-5', async () => {
    const onChange = await mount(3);
    const el = screen.getByLabelText(i18n.t('yourRating'));
    await fireEvent(el, 'accessibilityAction', { nativeEvent: { actionName: 'increment' } });
    expect(onChange).toHaveBeenLastCalledWith(3.5);
    await fireEvent(el, 'accessibilityAction', { nativeEvent: { actionName: 'decrement' } });
    expect(onChange).toHaveBeenLastCalledWith(2.5);
  });

  it('does not step past the ends', async () => {
    const onChange = await mount(5);
    await fireEvent(screen.getByLabelText(i18n.t('yourRating')), 'accessibilityAction', {
      nativeEvent: { actionName: 'increment' },
    });
    expect(onChange).toHaveBeenLastCalledWith(5);
  });

  it('neither steps nor offers actions when disabled', async () => {
    const onChange = jest.fn();
    await render(<UiStarInput value={3} onChange={onChange} label="Grade" disabled />);
    const el = screen.getByLabelText('Grade');
    expect(el.props.accessibilityActions).toEqual([]);
    await fireEvent(el, 'accessibilityAction', { nativeEvent: { actionName: 'increment' } });
    expect(onChange).not.toHaveBeenCalled();
  });

  it('draws StarRating rounded down to the half star, as web', async () => {
    await render(<StarRating grade={4.3} />);
    expect(starFills(screen.getByLabelText('4.3/5'))).toEqual([20, 20, 20, 20]);
  });
});
