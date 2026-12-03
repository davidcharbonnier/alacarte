describe('app.config', () => {
  const load = (variant?: string) => {
    const prev = process.env.APP_VARIANT;
    if (variant === undefined) delete process.env.APP_VARIANT;
    else process.env.APP_VARIANT = variant;
    try {
      let config:
        | { name: string; android: { package: string; permissions: string[] }; plugins: unknown[] }
        | undefined;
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

  it('declares the camera permission and the picker plugin without the microphone (#131)', () => {
    const c = load();
    expect(c.android.permissions).toContain('CAMERA');
    const picker = c.plugins.find((p) => Array.isArray(p) && p[0] === 'expo-image-picker') as [
      string,
      { cameraPermission: string; microphonePermission: boolean },
    ];
    expect(picker[1].cameraPermission).toMatch(/camera/);
    expect(picker[1].microphonePermission).toBe(false);
  });
});
