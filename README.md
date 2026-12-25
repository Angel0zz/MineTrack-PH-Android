# MineTrack PH Trial for Android

[Download MineTrack-PH-Trial.apk](https://github.com/Angel0zz/MineTrack-PH-Android/releases/download/v1.0.0-trial/MineTrack-PH-Trial.apk) · [Full 1.1.1 APK](https://github.com/Angel0zz/MineTrack-PH-Android/releases/download/v1.1.1-preview/MineTrack-PH.apk) · [MIT license](LICENSE)

Install **MineTrack-PH-Trial.apk** on Android 9 or later with an updated Android System WebView. The launcher name is **MineTrack PH Trial**. App ID is **ph.minetrack.mobile.trial**. The full app uses ph.minetrack.mobile, so both can be installed together. They have independent records, credentials and trial storage. The full app and APK are unchanged.

The trial begins on the first opening, not installation. It lasts 48 hours of elapsed wall-clock time, including time the app is closed. The expiry banner shows the local expiry date. After expiry the trial stops LIVE capture, rejects new manual sales and conversion of pending claims to sales, and disables the start buttons. Viewing, CSV export, JSON backup and restore, and reprinting existing records remain available. Existing sale corrections and payment updates are preserved.

The expiry screen says **Trial expired. Contact the provider for the full version.** No contact address, payment flow or automatic unlocking is configured. This trial is a separate application, so installing the full version does not automatically transfer the trial's records. Use Backup in Trial and Restore in the full Android app after checking your existing full-app records.

The native Android layer records the start separately from the sales database. Resetting or restoring the workspace does not restart the trial. Expiration is retained locally once observed. A high-water timestamp reduces simple backward-clock resets. This is an offline convenience restriction, not strong licensing. Clearing app data, uninstalling or modifying the open-source application can reset or remove it. No server, account activation or hardware fingerprinting is used.

## Printing and setup

Use Settings → Add Euler key to configure your own Euler credentials for authorized LIVE capture during the trial. Use Settings → Printer Settings for Android print services or the MXW01 BLE path. Claim tickets include the compact receipt update. Manual sales require no key or network during the trial.

## Build and verification

Run npm.cmd ci --ignore-scripts, then build.ps1 from this folder using the same Java/Android tools as the full app. The build creates **MineTrack-PH-Trial.apk**, retaining the existing local signing identity in the external signing folder. Source is copied here for a self-contained trial build. Do not publish signing files or credentials.

Nine mocked workflow tests passed, including expiration blocking new claims and sales, LIVE shutdown, and retained exports and backups. Java fixtures check the 48-hour boundary, sticky expiration and clock rollback. Browser smoke verifies disabled buttons after expiry, continued access to records and CSV, and expiry after reload. The signed APK is checked for its separate app identity.

Physical installation, printer behavior and actual LIVE capture remain unverified. This free trial preview is provided with its complete source on the trial branch. Euler's terms still apply to the use and distribution of an app with user-supplied keys. A trial is not permission to sell or distribute it outside the applicable provider terms.