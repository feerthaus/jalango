/**
 * JalanGo Pemandu (R7): the native Android/iOS driver app is a Capacitor shell
 * that loads jalango.my/demo/driver. When the page runs inside it, Capacitor
 * injects `window.Capacitor` with the native plugins; on the web every helper
 * here is a no-op, so nothing extra is bundled or downloaded for the PWA.
 */

interface Plugin {
  [method: string]: (...args: unknown[]) => Promise<unknown>;
}
interface CapacitorGlobal {
  isNativePlatform?: () => boolean;
  getPlatform?: () => string;
  Plugins?: Record<string, Plugin | undefined>;
}
const cap = (): CapacitorGlobal | undefined => (globalThis as { Capacitor?: CapacitorGlobal }).Capacitor;
const plugin = (name: string): Plugin | undefined => cap()?.Plugins?.[name];

/** True inside the JalanGo Pemandu app (not in a browser or the installed PWA). */
export function isNativeApp(): boolean {
  return Boolean(cap()?.isNativePlatform?.());
}

export interface NativeFix {
  lat: number;
  lng: number;
  heading: number | null;
}

/**
 * Location updates that keep coming while the app is in the background or the
 * screen is off (Android shows a fixed notification while this runs). Returns
 * a stop function. Only used while the driver is online.
 */
export async function watchBackgroundLocation(
  text: { title: string; message: string },
  onFix: (f: NativeFix) => void,
  onDenied: () => void,
): Promise<() => void> {
  const bg = plugin('BackgroundGeolocation');
  if (!bg) return () => undefined;
  const id = (await bg.addWatcher(
    { backgroundTitle: text.title, backgroundMessage: text.message, requestPermissions: true, stale: false, distanceFilter: 20 },
    (loc: { latitude: number; longitude: number; bearing?: number | null } | undefined, err: { code?: string } | undefined) => {
      if (err) {
        if (err.code === 'NOT_AUTHORIZED') onDenied();
        return;
      }
      if (loc) onFix({ lat: loc.latitude, lng: loc.longitude, heading: typeof loc.bearing === 'number' ? loc.bearing : null });
    },
  )) as string;
  return () => void bg.removeWatcher({ id }).catch(() => undefined);
}

/** Open the app's settings page (after location was refused). */
export function openAppSettings(): void {
  void plugin('BackgroundGeolocation')?.openSettings().catch(() => undefined);
}

/** Keep the screen on while online (drivers watch for offers). */
export function keepAwake(on: boolean): void {
  const k = plugin('KeepAwake');
  if (!k) return;
  void (on ? k.keepAwake() : k.allowSleep()).catch(() => undefined);
}

/** Ask once for notification permission (Android 13+ / iOS). */
export async function requestNotifyPermission(): Promise<void> {
  const n = plugin('LocalNotifications');
  if (!n) return;
  const s = (await n.checkPermissions().catch(() => null)) as { display?: string } | null;
  if (s?.display !== 'granted') await n.requestPermissions().catch(() => undefined);
}

let nextId = 1;
/** A phone notification (sound + banner), e.g. a new booking offer while the app is in the background. */
export function notify(title: string, body: string): void {
  const n = plugin('LocalNotifications');
  if (!n) return;
  void n.schedule({ notifications: [{ id: nextId++, title, body }] }).catch(() => undefined);
}
