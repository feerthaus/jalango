# JalanGo Pemandu (Android / iOS)

Native driver app for the JalanGo Ride pilot. It is a [Capacitor 8](https://capacitorjs.com) shell
that opens **https://jalango.my/demo/driver** (driver mode), so every web deploy updates the app
without a store release. The native part adds what a browser can't do well:

| Feature | Plugin | When |
| --- | --- | --- |
| Location while the app is in the background / screen off | `@capacitor-community/background-geolocation` | only while the driver is **online** (Android shows a fixed notification) |
| Screen kept on | `@capacitor-community/keep-awake` | while online |
| Phone notification for a new booking offer | `@capacitor/local-notifications` | app in the background |

The web side is `web/src/lib/native.ts`: it talks to `window.Capacitor.Plugins` and does nothing in a
browser. Sign-in in the app is by email and password (Google/Facebook buttons are hidden there).
No internet: `www/offline.html` is shown, with a retry button.

- App id: `my.jalango.driver` · name: **JalanGo Pemandu**
- Icons and splash: generated from `resources/icon.svg` (the JalanGo mark).

## Test on an Android phone (no Play account needed)

1. GitHub → Actions → **Driver app (Android)** → latest run → download `jalango-pemandu-debug-apk`.
2. Unzip, copy `app-debug.apk` to the phone, open it and allow "install unknown apps".
3. Sign in with the driver's email and password, tap **Online**, allow location ("While using the app")
   and notifications.

## Develop

```bash
cd driver-app
npm ci
npx cap sync          # after changing capacitor.config.json or plugins
npx cap open android  # Android Studio
npx cap open ios      # Xcode (macOS only)
```

## Store release (after the developer accounts exist)

**Google Play** (USD 25 once):
- Create an upload key (`keytool`), keep it outside the repo; build a signed `.aab`
  (Android Studio → Generate Signed Bundle, or a CI job with the key in GitHub secrets).
- Play Console declarations: **foreground service type "location"** (with a short video of going
  online and the notification), Data safety form (precise location, collected only while online,
  for app functionality; not shared), privacy policy URL `https://jalango.my/privacy`.
- Closed testing first: new personal developer accounts must run a closed test with 12+ testers for
  14 days before production.

**Apple App Store** (USD 99 / year, Mac with Xcode needed):
- Set the Team in Xcode, bump the version, Product → Archive → upload; TestFlight first.
- App Review notes: explain the driver-only purpose, give a demo driver login, and mention that
  background location runs only while online. Apple can reject apps that are only a website
  (guideline 4.2); the native background location, notifications and screen-on behaviour are the
  reason this app exists.

Until the APAD licence is approved, the app shows the same DEMO / RINTIS labels as the website.
