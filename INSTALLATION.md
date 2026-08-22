# Installation and pairing

## Install the APK

1. Copy the GELA Mobile APK to the Android phone.
2. Open the APK and allow installation from that source if Android requests it.
3. Install updates over the existing app to preserve the remembered PC. Do not
   uninstall first unless a full connection reset is intended.

## Prepare GELA on Windows

1. Start the current GELA Windows application.
2. Right-click the GELA tray icon.
3. Open **სერვისები და კავშირი** and choose **მობილური კავშირი**.
4. If Windows Firewall asks, allow GELA on private networks only.

The connection window displays a local IPv4 address with port `8765` and a
temporary six-digit pairing code.

## Pair the phone

1. Connect the phone and PC to the same Wi-Fi or private LAN.
2. Enter the displayed `address:port` in GELA Mobile.
3. Enter the six-digit code before it expires.
4. Tap **Establish secure link**.

Use the compact **EN / KA** control beneath the Gela header to change the mobile
interface language. The choice is saved on the phone and does not change the
language of commands sent to Gela.

After successful pairing, the phone stores the PC identity and access token in
Android secure storage. Later launches check the saved PC automatically. If the
PC is temporarily unavailable, the app retains it and offers **Reconnect to
saved PC** instead of discarding the pairing.

Use **Disconnect / Forget this PC** only when the saved authorization should be
removed. Clearing Android app data or uninstalling the app also removes it.

## Use Gela from another internet connection

Remote access is optional and requires Android 8 or newer.

1. Install Tailscale on Windows and Android, then sign both devices into the
   same Tailscale network.
2. On Windows open Gela's **Services and connection → Mobile connection**
   window.
3. Select the encrypted remote-access setup action. Gela configures a private
   HTTPS address that forwards only to its loopback bridge.
4. Keep the phone on the local network for one successful status check so the
   already paired app securely learns and saves the remote address. If that is
   not possible, pair directly using the displayed HTTPS address and a new code.
5. Disable phone Wi-Fi and reconnect over mobile data to verify remote access.

No router port forwarding or public IP is required. Do not enable Tailscale
Funnel for Gela. Local Wi-Fi remains available and the app automatically tries
the saved local and private HTTPS routes before local rediscovery.

Wake-on-LAN normally works only while the phone can reach the PC's local network.
A sleeping or shut-down PC cannot answer Tailscale by itself; remote wake would
require a separate always-on device on the PC's LAN and is not part of this
phase.

## View the PC screen

1. Complete the private HTTPS setup above.
2. In the mobile screen viewer, select **Authorize with biometrics**. The paired
   phone requests 15 minutes of view-only access through private HTTPS. PC-side
   approval remains available as a fallback.
3. On Android open **Computers → View PC screen**.
4. Close the viewer when finished or revoke permission immediately from the PC.

The first release is view-only. It does not send taps, keyboard input, or mouse
commands. Screen frames are refused over the local cleartext HTTP address.

## Clipboard and file transfer

Open **Activity → Transfer** for explicit clipboard and file actions. On Windows,
open **სერვისები და კავშირი → მობილური ფაილების საქაღალდე** from Gela's tray.
Phone uploads appear in the `inbox` folder. Copy a PC file into `outbox`, then
refresh the mobile outbox to save or open it through Android. Each file is
limited to 25 MB; transfers never execute or automatically open received files.

## Troubleshooting

- Confirm the PC and phone are on the same non-guest network.
- Confirm GELA is running and port `8765` is listening.
- Allow `Gela.exe` through Windows Firewall on private networks.
- Do not use a public IP address or router port forwarding.
- For remote access, confirm Tailscale shows both devices connected to the same
  network and that the PC window reports an encrypted HTTPS address.
- Generate a new pairing code if the displayed code expired or was already used.
- Some routers isolate Wi-Fi clients; disable client/AP isolation or use a normal
  private network.
