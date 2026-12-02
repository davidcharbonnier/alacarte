describe('app.config', () => {
  const load = (variant?: string) => {
    const prev = process.env.APP_VARIANT;
    if (variant === undefined) delete process.env.APP_VARIANT;
    else process.env.APP_VARIANT = variant;
    try {
      let config: { name: string; android: { package: string } } | undefined;
      jest.isolateModules(() => {
        config = require('../../app.config').default;
      });
      return config as NonNullable<typeof config>;
    } finally {
      if (prev === undefined) delete process.env.APP_VARIANT;
      else process.env.APP_VARIANT = prev;
    }
  };

  it('keeps the Flutter release identity by default', () => {
    const c = load();
    expect(c.android.package).toBe('com.alacarte.alc_client');
    expect(c.name).toBe('À la carte');
  });

  it('adds the .debug suffix and label for APP_VARIANT=debug', () => {
    const c = load('debug');
    expect(c.android.package).toBe('com.alacarte.alc_client.debug');
    expect(c.name).toBe('À la carte (Debug)');
  });

  it('treats any other variant as release', () => {
    expect(load('release').android.package).toBe('com.alacarte.alc_client');
  });
});
