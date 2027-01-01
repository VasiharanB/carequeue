# The Android app

The app is the CareQueue website packed for Android with [Capacitor](https://capacitorjs.com). The pages are inside the app, and it talks to the live server at the address in `frontend/.env.app`. Patients and staff use the same app. The staff area is at the bottom of the Home page.

## What is different from the website

| | Website | Android app |
|---|---|---|
| Speaking a question | The browser's speech service | Android's speech service |
| Reading messages aloud | The browser's voices | The phone's voices |
| Staying signed in | Until the tab closes | Until the sign-in expires (12 hours) |
| Back button | The browser's | Goes back a page, then leaves the app |
| QR code at the door | Opens the website | Can open check-in in the app, once Android has verified the link |
| Server asleep | The page loads slowly | The app opens at once and says it is connecting |

The app shows alerts while it is open. It does not send push notifications when it is closed.

## Install the APK

1. Send the APK to the phone and open it.
2. Android asks to allow installs from that app, such as Files or Chrome. Allow it.
3. Choose Install. It needs Android 8 or newer.

Play Protect may warn about an unknown developer, because the app is not from the Play Store.

## Build it yourself

You need Node 24, Java 21 and the Android SDK (Android Studio installs the last two).

```
cd frontend
npm ci
npm run build:app
cd android
./gradlew assembleDebug
```

On Windows, use `gradlew.bat assembleDebug`. The APK is in `frontend/android/app/build/outputs/apk/debug/`.

Run `npm run build:app` again after every change to the pages. Run `npm run build` before you put up the website from the same folder.

### Signed release

Keep the key and its password out of this repository. Put them in one folder, with a `keystore.properties` file:

```
storeFile=carequeue-release.jks
storePassword=...
keyAlias=carequeue
```

Then set `CAREQUEUE_KEYSTORE` to the full path of that file and run `./gradlew assembleRelease`. Raise `versionCode` in `frontend/android/app/build.gradle` for every new release. An update installs over the old app only when it is signed with the same key. With another key, also change the fingerprint in `frontend/public/.well-known/assetlinks.json`.

## If the server moves

Change the address in `frontend/.env.app` and in `frontend/android/app/src/main/AndroidManifest.xml`, then build again. The server lets the app in through `config.middleware.android_app`.
