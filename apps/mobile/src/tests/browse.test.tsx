import { fireEvent, render, screen } from '@testing-library/react-native';
import { I18nextProvider } from 'react-i18next';
import Browse from '../app/(tabs)/browse';
import { i18n } from '../lib/i18n';
import { rememberedTab, rememberTab } from '../lib/items';

const mockReplace = jest.fn();
const mockPush = jest.fn();
jest.mock('expo-router', () => ({
  useRouter: () => ({ replace: mockReplace, push: mockPush }),
}));
jest.mock('../lib/api', () => ({
  $api: {
    useQuery: (_m: string, path: string) =>
      path === '/api/schemas'
        ? {
            data: {
              schemas: [
                {
                  name: 'cheese',
                  display_name: { fr: 'Cheese', en: 'Cheese' },
                  icon: 'cheese',
                  color: 'type-3',
                  is_active: true,
                },
              ],
            },
          }
        : { data: undefined },
  },
}));

const mount = (ui: React.ReactElement) =>
  render(<I18nextProvider i18n={i18n}>{ui}</I18nextProvider>);

beforeEach(() => {
  jest.clearAllMocks();
});

describe('Browse tab', () => {
  it('lists the active types and opens one on All, whatever was remembered', async () => {
    rememberTab('cheese', 'mine');
    await mount(<Browse />);
    await fireEvent.press(screen.getByRole('button', { name: /Cheese/ }));
    expect(mockReplace).toHaveBeenCalledWith({
      pathname: '/items/[itemType]',
      params: { itemType: 'cheese' },
    });
    expect(rememberedTab('cheese')).toBe('all');
  });

  it('opens the cross-type search', async () => {
    await mount(<Browse />);
    await fireEvent.press(screen.getByRole('button', { name: i18n.t('searchAllTypes') }));
    expect(mockPush).toHaveBeenCalledWith('/search');
  });
});
