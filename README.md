# MineTrack PH for Android

A free, open-source sales tracker for Android phones and tablets. Record sales offline or use your own Euler key to queue pinned comments during a LIVE broadcast. Your records stay on your device unless you export or back them up.

**[Download MineTrack-PH.apk](https://github.com/Angel0zz/MineTrack-PH-Android/releases/download/v1.1.1-preview/MineTrack-PH.apk)** · [Release notes](https://github.com/Angel0zz/MineTrack-PH-Android/releases/tag/v1.1.1-preview) · [MIT license](LICENSE)

This is a preview for Android 9 and later. Installation on physical devices, real LIVE pin delivery and printing still need testing. You can try **Manual input** without a key.

## Install the preview

1. Copy **MineTrack-PH.apk** to an Android phone or tablet running Android 9 or later with an up-to-date Android System WebView. Open the file on the device and review the install prompt. Only install builds you trust.
2. Use **Manual input** immediately. Enter a customer name or username, item number and PHP amount. A comment is optional. Choose **Save sale** or **Save & Print**.
3. Tap any transaction to mark payment, edit, cancel, reprint or view history. Corrections and cancellations require a reason. Filters apply to the transaction list and CSV export. Summary cards cover all sessions and exclude cancelled sales.
4. Use **Settings** (the sliders at top right) for shop name, paper width, Euler key, backup, restore or reset.

The mobile app works independently of Windows. The first install starts empty. Android saves records in private SQLite storage. There is no cross-device sync. Reinstalling after uninstall or clearing app data can erase local records. Back up first. For an in-place update, keep the same app ID and signing identity and increase the version code.

**Printing** uses Android’s system print dialog. Use a compatible print service or Save as PDF. Select 58 mm or 80 mm in Settings. Physical margins depend on the printer. Printer Settings also supports direct BLE connections to MXW01 mini printers. Other mini-printer protocols and Classic Bluetooth/SPP are unsupported. Cancelling printing leaves the sale saved.

**Backups** are plaintext Android JSON files up to 16 MB. They contain customer data, transaction history, discarded pins and settings. Store them privately. Restore replaces the local workspace after confirmation. Windows backups use a different format. Reset does not remove the separately saved key. Remove the key under Settings before passing on the device.

## Printer Settings in local version 1.1

Open **Settings → Printer Settings**. For standard printers choose Android print service / PDF, then choose the physical printer in the print dialog. For MXW01, request Bluetooth permission, discover, select and connect the printer. Use Test print before a claim ticket. Use the app Settings for system paper width and comment inclusion. MXW01 width is fixed at 384 dots. Feed uses 60 blank raster lines.

The 1.1.1 preview includes Printer Settings and compact receipt heights. Read [the shared integration notes](../PRINTER-SETTINGS.md) for tests and physical checks.

## LIVE capture

Manual entry needs no account, internet connection or PC. LIVE requires internet, a supported Euler account and permission for capture and storage.

**Before using direct keys or sharing the APK**, review [Euler terms §§7.2(g)–7.4](https://www.eulerstream.com/terms). The user-supplied-key exception requires the full source to be publicly available under an open-source license, free of charge and not offered commercially. This project is free and offered noncommercially. Each user needs their own Euler key. Never post keys, private backups or customer details in GitHub issues. Confirm TikTok permissions and consent for customer data. A working socket alone cannot establish permission.

1. In **Settings → Add Euler key**, save your own API key. Android Keystore protects the encryption key. The API key is excluded from the workspace, CSV and JSON backups. The native client connects to the [Euler WebSocket service](https://www.eulerstream.com/websockets) directly. No account ID, Vercel deployment or PC is needed for this connection.
2. Tap **Start LIVE**, enter only the broadcasting host’s username, confirm permissions and tap **Connect LIVE**. Keep MineTrack in the foreground. This preview does not run a background capture service.
3. In an authorized test broadcast, ask one participant to post a comment and a different participant to pin it. Check that the original customer, exact text and pin operator are correct. No keyword is needed. Enter the item and amount to record a sale. **Later** keeps a draft. New pins wait while you type. **Manual input** remains available.
4. Check repeated pins, unpins, a different customer with identical text, reconnect and drafts. Pin IDs limit replay within the active session or a known room. Missing identifiers can permit repeats. Verify incomplete entries against the LIVE before saving. Unpinning does not delete records. Ordinary chat and gifts are ignored.
5. A **4404** close means Euler could not see the broadcast. Check the host and use **Reconnect**. For **4429**, wait at least a minute. Check for missed pins whenever the app is backgrounded or a connection is interrupted. End LIVE before changing hosts.

## Build from source on Windows

Use PowerShell, Node.js 24, JDK 17 and Android SDK Platform 35 with Build Tools 35.0.0. Set JAVA_HOME and ANDROID_HOME if using your own SDK. No Android Studio project or Gradle daemon is required. Run from this folder.

```powershell
npm.cmd ci --ignore-scripts
.\build.ps1
npm.cmd test
npm.cmd run lint
npm.cmd run smoke
```

The build downloads pinned Java dependencies from Maven Central if absent, verifies their SHA-256 hashes and builds the bundled interface. The script compiles the Android activity, runs the offline handshake check, creates a signed preview APK and verifies its signature and alignment. Browser smoke tests use headless Microsoft Edge and simulated native services. The private preview signing files live under %LOCALAPPDATA%\MineTrackAndroidSigning and are tied to the Windows account. Keep them private and preserve them for local updates. Never include them in published source.

## Verification

The local build passed strict TypeScript checks, formatting, six workflow tests, an offline Java WebSocket handshake test, and browser checks at widths of 320, 390, 600, 800 and 1280 pixels. Browser checks used synthetic records and a simulated Android bridge. The APK signature and alignment were checked. Device installation, real SQLite restart and key storage, physical printing and actual pin delivery are still unverified.

Source for the Android version is in `native`, `src`, `res`, `test` and the project root. Third-party notices are in `licenses`. The Android source is available under the [MIT license](LICENSE). No build outputs, signing files or user data are needed in a public source tree.
## Separate 48-hour trial

[Download the trial APK](https://github.com/Angel0zz/MineTrack-PH-Android/releases/download/v1.0.0-trial/MineTrack-PH-Trial.apk) · [Trial source](https://github.com/Angel0zz/MineTrack-PH-Android/tree/trial)

The trial starts on first opening. After 48 hours it stops LIVE capture and new sales. Viewing, CSV export and backups stay available. It uses separate storage and can be installed beside the full app. This local trial can reset when app data is cleared or the app is reinstalled. Neither APK requires a separate server. Keep your own Euler credentials private.