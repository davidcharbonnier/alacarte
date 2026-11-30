import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { I18nextProvider } from 'react-i18next';
import SignIn from '../app/sign-in';
import { useAuth } from '../lib/auth';
import { i18n } from '../lib/i18n';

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

  it('shows the error and re-enables the button when sign-in fails', async () => {
    (useAuth as jest.Mock).mockReturnValue({
      signIn: jest.fn().mockRejectedValue(new Error('boom')),
    });
    await renderScreen();

    await fireEvent.press(screen.getByRole('button'));

    expect(await screen.findByText('boom')).toBeTruthy();
    expect(screen.getByRole('button').props.accessibilityState?.disabled).toBeFalsy();
  });
});
