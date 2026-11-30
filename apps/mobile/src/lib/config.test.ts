describe('config', () => {
  const env = { ...process.env };
  afterEach(() => {
    process.env = { ...env };
    jest.resetModules();
  });

  it('fails fast when a variable is missing', () => {
    process.env.EXPO_PUBLIC_API_BASE_URL = '';
    process.env.EXPO_PUBLIC_GOOGLE_CLIENT_ID = 'id';
    expect(() => require('./config')).toThrow('EXPO_PUBLIC_API_BASE_URL is required');
  });

  it('reads both variables', () => {
    process.env.EXPO_PUBLIC_API_BASE_URL = 'https://api.test';
    process.env.EXPO_PUBLIC_GOOGLE_CLIENT_ID = 'id';
    expect(require('./config').config).toEqual({
      apiBaseUrl: 'https://api.test',
      googleWebClientId: 'id',
    });
  });
});
