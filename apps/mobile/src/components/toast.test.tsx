import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { I18nextProvider } from 'react-i18next';
import { Pressable, Text } from 'react-native';
import { i18n } from '../lib/i18n';
import { TOAST_MS, ToastProvider, useToast } from './toast';

function Trigger() {
  const toast = useToast();
  return (
    <>
      <Pressable accessibilityRole="button" onPress={() => toast.success('saved')}>
        <Text>ok</Text>
      </Pressable>
      <Pressable accessibilityRole="button" onPress={() => toast.error('failed')}>
        <Text>ko</Text>
      </Pressable>
      <Pressable accessibilityRole="button" onPress={() => toast.warning('partly')}>
        <Text>warn</Text>
      </Pressable>
    </>
  );
}

const renderToasts = () =>
  render(
    <I18nextProvider i18n={i18n}>
      <ToastProvider>
        <Trigger />
      </ToastProvider>
    </I18nextProvider>,
  );

describe('ToastProvider', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it('hides a success toast after its duration', async () => {
    await renderToasts();
    await fireEvent.press(screen.getByText('ok'));
    expect(screen.getByText('saved')).toBeTruthy();

    await act(() => jest.advanceTimersByTime(TOAST_MS.success));
    expect(screen.queryByText('saved')).toBeNull();
  });

  it('offers Dismiss on a warning', async () => {
    await renderToasts();
    await fireEvent.press(screen.getByText('warn'));
    await fireEvent.press(screen.getByText(i18n.t('dismiss')));
    expect(screen.queryByText('partly')).toBeNull();
  });

  it('replaces the toast and dismisses an error from its action', async () => {
    await renderToasts();
    await fireEvent.press(screen.getByText('ok'));
    await fireEvent.press(screen.getByText('ko'));
    expect(screen.queryByText('saved')).toBeNull();

    await fireEvent.press(screen.getByText(i18n.t('dismiss')));
    expect(screen.queryByText('failed')).toBeNull();
  });
});
