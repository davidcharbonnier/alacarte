import { act, render, screen } from '@testing-library/react-native';
import { Text } from 'react-native';
import { Uniwind } from 'uniwind';
import { ThemeProvider, useThemePreference } from './theme';

function Probe() {
  const { preference, setPreference } = useThemePreference();
  return <Text onPress={() => setPreference('dark')}>{preference}</Text>;
}

describe('ThemeProvider', () => {
  it('applies the preference to Uniwind, on mount and on change', async () => {
    const spy = jest.spyOn(Uniwind, 'setTheme');
    await render(
      <ThemeProvider initial="light">
        <Probe />
      </ThemeProvider>,
    );
    expect(spy).toHaveBeenCalledWith('light');
    await act(() => screen.getByText('light').props.onPress());
    expect(spy).toHaveBeenLastCalledWith('dark');
  });

  it('refuses the hook outside the provider', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => {});
    await expect(render(<Probe />)).rejects.toThrow('ThemeProvider');
  });
});
