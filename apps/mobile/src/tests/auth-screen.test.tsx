import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { I18nextProvider } from 'react-i18next';
import SignIn from '../app/auth';
import { useAuth } from '../lib/auth';
import { i18n } from '../lib/i18n';
import { GoogleError, SignInError } from '../lib/sign-in-error';

jest.mock('../lib/auth', () => ({ useAuth: jest.fn() }));

const renderScreen = () =>
  render(
    <I18nextProvider i18n={i18n}>
      <SignIn />
    </I18nextProvider>,
  );

describe('SignIn', () => {
  it('starts the sign-in flow from the Google button', async () => {
    const signIn = jest.fn().mockResolvedValue(undefined);
    (useAuth as jest.Mock).mockReturnValue({ signIn });
    await renderScreen();

    await fireEvent.press(screen.getByRole('button', { name: i18n.t('continueWithGoogle') }));

    await waitFor(() => expect(signIn).toHaveBeenCalled());
  });

  it('shows the backend message and re-enables the button when sign-in fails', async () => {
    (useAuth as jest.Mock).mockReturnValue({
      signIn: jest.fn().mockRejectedValue(new SignInError('Invalid Google token')),
    });
    await renderScreen();

    await fireEvent.press(screen.getByRole('button'));

    expect(await screen.findByText('Invalid Google token')).toBeTruthy();
    expect(screen.getByRole('button').props.accessibilityState?.disabled).toBeFalsy();
  });

  it('localizes Google failures and falls back to the generic message', async () => {
    const signIn = jest
      .fn()
      .mockRejectedValueOnce(new GoogleError('googleIdTokenFailed'))
      .mockRejectedValueOnce(new Error('Network request failed'));
    (useAuth as jest.Mock).mockReturnValue({ signIn });
    await renderScreen();

    await fireEvent.press(screen.getByRole('button'));
    expect(await screen.findByText(i18n.t('googleIdTokenFailed'))).toBeTruthy();

    await fireEvent.press(screen.getByRole('button'));
    expect(await screen.findByText(i18n.t('signInFailed'))).toBeTruthy();
    expect(screen.queryByText('Network request failed')).toBeNull();
  });
});
