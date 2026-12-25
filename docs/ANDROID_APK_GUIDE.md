# Trade Doctor (TradeMind) — Make an Android APK and install it on your phone

An **APK** is an Android app file. You copy it to your phone and install it, no Play Store needed. The project already contains the Android wrapper (`android/` folder, made with Capacitor), so you do **not** need to write anything.

There are two ways to get the APK. **Route A needs no Android Studio** and is the easiest.

> ⚠️ What you get is a **debug APK**. It installs and runs fine on your own phone and on friends' phones. It is not signed for the Play Store (see "Going further" at the end).

---

## Route A — Build it in the cloud with GitHub (recommended, about 15 minutes)

1. Create a free account at https://github.com.
2. Click **New repository**, name it `trademind`, choose **Private**, and create it.
3. Upload the project. Easiest way: on the new repository page click **uploading an existing file** and drag in **everything inside the unzipped `trademind` folder** (including the hidden `.github` folder and the `android` folder). If your computer hides the `.github` folder, use GitHub Desktop (https://desktop.github.com) instead: *File → Add local repository → Publish repository*.
   - **Never upload** `.env.local`. It is already listed in `.gitignore`.
4. Nothing to do here: the workflow already contains your Supabase project address and its public (anon) key, so sign-in and sync work in the app.
5. Open the **Actions** tab. If asked, click *"I understand my workflows, go ahead and enable them"*.
6. Click **Build Android APK** in the left list, then **Run workflow → Run workflow**.
7. Wait about 5–10 minutes until the run shows a green tick.
8. Open the finished run. At the bottom, under **Artifacts**, click **Trade-Doctor-apk**. A zip downloads. Unzip it to get `Trade-Doctor.apk`.
9. Send `Trade-Doctor.apk` to your phone (USB cable, Google Drive, WhatsApp "document", or email to yourself).
10. On the phone, tap the file. Android will say it is from an "unknown source". Tap **Settings → Allow from this source**, go back and tap **Install**. Open **TradeMind**.

If the run shows a red cross, open it, click the failed step and copy the last 20 lines of red text. That tells us exactly what to fix.

## Route B — Build it yourself with Android Studio (about 45 minutes the first time)

1. Install Node.js 22+ (https://nodejs.org) and **Android Studio** (https://developer.android.com/studio). Android Studio also installs a compatible Java.
2. In a terminal, inside the `trademind` folder:
   ```
   npm install
   npm run android:sync
   npm run android:open
   ```
3. Android Studio opens the `android` project. Wait for **Gradle sync** to finish (first time takes several minutes and downloads a lot).
4. Menu: **Build → Build Bundle(s) / APK(s) → Build APK(s)**. When the popup says *APK(s) generated*, click **locate**. The file is `app/build/outputs/apk/debug/app-debug.apk`.
5. Install it as in step 9–10 of Route A, or plug your phone in (USB debugging on) and press the green ▶ **Run** button in Android Studio.

## After you change the app

Every time the web app changes, you need a fresh APK: re-run the workflow (Route A) or `npm run android:sync` then rebuild (Route B). The app on the phone does not update by itself.

## What works inside the app

| Feature | In the APK |
|---|---|
| Dashboard, Doctor, Notebook, Journal, Performance, Behavior Lab, Coach, Reports | ✅ Works, offline in demo mode |
| CSV upload (Doctor, Import) | ✅ Opens the phone's file picker |
| Demo mode data | ✅ Stored on the phone only. **Uninstalling the app deletes it.** Use Settings → Export first |
| Supabase sign-in and sync | ✅ Works when the phone is online and the secrets in step 4 were set |
| Email-confirmation and password-reset links | ⚠️ They open in the phone's browser, not the app. Confirm the email, then come back and sign in |
| Offline page caching (service worker) | Not needed: the app files are already on the phone |
| Fonts | The Inter font is loaded online; offline the phone's normal font is used |

The Android app has backups to Google turned off on purpose, because the data is financial-style personal data.

## Going further (only if you want it on Google Play)

- Change `appId` in `capacitor.config.ts` from `com.trademind.app` to one you own (for example `com.yourname.trademind`). **It can never change after you publish.**
- Play Store needs a **signed release bundle (.aab)**, a Google Play developer account (one-time fee, about US$25), a privacy-policy URL (your finished `docs/PRIVACY_POLICY.md` published on your site), and a "Data safety" form. Ask and we can add a signed-release workflow.
- Keep the wording honest in the listing: TradeMind gives no signals, places no orders and is not financial advice.

## Troubleshooting

| Problem | Fix |
|---|---|
| "App not installed" | Uninstall any older TradeMind first, then install again. |
| Can't find the file after download | Check the phone's **Downloads** folder / Files app. |
| Workflow fails at "Install web dependencies" | Make sure `package-lock.json` was uploaded. |
| Workflow fails at "Build the debug APK" | Copy the last red lines of the log and send them to us. |
| White screen on opening | Re-run the workflow (a stale build). Confirm `npm run build` works on your computer. |
| Android Studio says "Java version" error | Use Android Studio's bundled JDK: *Settings → Build Tools → Gradle → Gradle JDK*. |
