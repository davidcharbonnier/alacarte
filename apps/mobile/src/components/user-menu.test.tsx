import { fireEvent, render, screen } from '@testing-library/react-native';
import { I18nextProvider } from 'react-i18next';
import { useAuth } from '../lib/auth';
import { i18n } from '../lib/i18n';
import { UserMenu } from './user-menu';

const mockReplace = jest.fn();
jest.mock('expo-router', () => ({ useRouter: () => ({ replace: mockReplace }) }));
jest.mock('../lib/auth', () => ({ useAuth: jest.fn() }));
jest.mock('../lib/api', () => ({
  $api: {
    useQuery: () => ({
      data: { display_name: 'Ada L', full_name: 'Ada Lovelace', email: 'ada@x.io', avatar: '' },
    }),
  },
}));

const signOut = jest.fn();
const t = (key: string) => i18n.t(key);

// measureInWindow has no layout under Jest: report a fixed anchor.
beforeEach(() => {
  jest.clearAllMocks();
  (useAuth as jest.Mock).mockReturnValue({ signOut });
  jest
    .spyOn(require('react-native').View.prototype, 'measureInWindow' as never)
    .mockImplementation(((cb: (...n: number[]) => void) => cb(300, 20, 36, 36)) as never);
});

async function openMenu() {
  await render(
    <I18nextProvider i18n={i18n}>
      <UserMenu />
    </I18nextProvider>,
  );
  await fireEvent.press(screen.getByRole('button', { name: t('userProfile') }));
}

describe('UserMenu', () => {
  it('shows the profile summary and opens Settings', async () => {
    await openMenu();
    expect(screen.getByText('Ada L')).toBeTruthy();
    expect(screen.getByText('ada@x.io')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: t('settings') }));
    expect(mockReplace).toHaveBeenCalledWith('/settings');
  });

  it('signs out only after the confirmation', async () => {
    await openMenu();
    await fireEvent.press(screen.getByRole('button', { name: t('signOut') }));
    expect(screen.getByText(t('signOutConfirmation'))).toBeTruthy();

    await fireEvent.press(screen.getByRole('button', { name: t('cancel') }));
    expect(signOut).not.toHaveBeenCalled();

    await fireEvent.press(screen.getByRole('button', { name: t('userProfile') }));
    await fireEvent.press(screen.getByRole('button', { name: t('signOut') }));
    await fireEvent.press(screen.getAllByRole('button', { name: t('signOut') }).at(-1) as never);
    expect(signOut).toHaveBeenCalledTimes(1);
  });
});
