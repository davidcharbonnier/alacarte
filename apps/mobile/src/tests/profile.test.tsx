import { fireEvent, render, screen } from '@testing-library/react-native';
import { I18nextProvider } from 'react-i18next';
import Browse from '../app/(tabs)/browse';
import Profile from '../app/(tabs)/profile';
import { useAuth } from '../lib/auth';
import { i18n } from '../lib/i18n';

const mockReplace = jest.fn();
const mockPush = jest.fn();
jest.mock('expo-router', () => ({
  useRouter: () => ({ replace: mockReplace, push: mockPush }),
}));
jest.mock('../lib/auth', () => ({ useAuth: jest.fn() }));
jest.mock('../lib/api', () => ({
  $api: {
    useQuery: (_m: string, path: string) =>
      path === '/api/schemas'
        ? {
            data: {
              schemas: [
                {
                  name: 'cheese',
                  display_name: 'Cheese',
                  icon: 'cheese',
                  color: 'type-3',
                  is_active: true,
                },
              ],
            },
          }
        : {
            data: {
              display_name: 'Ada L',
              full_name: 'Ada Lovelace',
              email: 'ada@x.io',
              avatar: '',
            },
          },
  },
}));

const signOut = jest.fn();
const t = (key: string) => i18n.t(key);
const mount = (ui: React.ReactElement) =>
  render(<I18nextProvider i18n={i18n}>{ui}</I18nextProvider>);

beforeEach(() => {
  jest.clearAllMocks();
  (useAuth as jest.Mock).mockReturnValue({ signOut });
});

describe('Profile tab', () => {
  it('shows the profile summary and opens Settings and Privacy', async () => {
    await mount(<Profile />);
    expect(screen.getByText('Ada L')).toBeTruthy();
    expect(screen.getByText('ada@x.io')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: t('settings') }));
    expect(mockPush).toHaveBeenCalledWith('/settings');
    await fireEvent.press(screen.getByRole('button', { name: new RegExp(t('privacySettings')) }));
    expect(mockPush).toHaveBeenCalledWith('/privacy');
  });

  it('signs out only after the confirmation', async () => {
    await mount(<Profile />);
    await fireEvent.press(screen.getByRole('button', { name: t('signOut') }));
    expect(screen.getByText(t('signOutConfirmation'))).toBeTruthy();

    await fireEvent.press(screen.getByRole('button', { name: t('cancel') }));
    expect(signOut).not.toHaveBeenCalled();

    await fireEvent.press(screen.getByRole('button', { name: t('signOut') }));
    await fireEvent.press(screen.getAllByRole('button', { name: t('signOut') }).at(-1) as never);
    expect(signOut).toHaveBeenCalledTimes(1);
  });
});

describe('Browse tab', () => {
  it('lists the active types and opens one', async () => {
    await mount(<Browse />);
    await fireEvent.press(screen.getByRole('button', { name: new RegExp(t('cheese')) }));
    expect(mockReplace).toHaveBeenCalledWith({
      pathname: '/items/[itemType]',
      params: { itemType: 'cheese' },
    });
  });
});
