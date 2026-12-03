import { afterEach, describe, expect, it, vi } from 'vitest';
import { isNativeApp, keepAwake, notify, watchBackgroundLocation } from './native';

const g = globalThis as { Capacitor?: unknown };
afterEach(() => {
  delete g.Capacitor;
});

describe('driver app bridge (R7)', () => {
  it('does nothing in a browser', async () => {
    expect(isNativeApp()).toBe(false);
    keepAwake(true);
    notify('a', 'b');
    const stop = await watchBackgroundLocation({ title: 't', message: 'm' }, () => undefined, () => undefined);
    expect(typeof stop).toBe('function');
  });

  it('uses the native plugins inside the app', async () => {
    let cb: ((loc: unknown, err: unknown) => void) | null = null;
    const removeWatcher = vi.fn(async () => undefined);
    const keep = vi.fn(async () => undefined);
    const schedule = vi.fn(async () => undefined);
    g.Capacitor = {
      isNativePlatform: () => true,
      Plugins: {
        BackgroundGeolocation: {
          addWatcher: vi.fn(async (_o: unknown, c: (loc: unknown, err: unknown) => void) => {
            cb = c;
            return 'w1';
          }),
          removeWatcher,
        },
        KeepAwake: { keepAwake: keep, allowSleep: vi.fn(async () => undefined) },
        LocalNotifications: { schedule },
      },
    };
    expect(isNativeApp()).toBe(true);
    const fixes: unknown[] = [];
    let denied = false;
    const stop = await watchBackgroundLocation({ title: 't', message: 'm' }, (f) => fixes.push(f), () => (denied = true));
    cb!({ latitude: 2.75, longitude: 101.7, bearing: 90 }, undefined);
    cb!(undefined, { code: 'NOT_AUTHORIZED' });
    expect(fixes).toEqual([{ lat: 2.75, lng: 101.7, heading: 90 }]);
    expect(denied).toBe(true);
    stop();
    expect(removeWatcher).toHaveBeenCalledWith({ id: 'w1' });
    keepAwake(true);
    expect(keep).toHaveBeenCalled();
    notify('Tawaran', 'Buka app');
    expect(schedule).toHaveBeenCalledWith({ notifications: [{ id: expect.any(Number), title: 'Tawaran', body: 'Buka app' }] });
  });
});
