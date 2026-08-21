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

After successful pairing, the phone stores the PC identity and access token in
Android secure storage. Later launches check the saved PC automatically. If the
PC is temporarily unavailable, the app retains it and offers **Reconnect to
saved PC** instead of discarding the pairing.

Use **Disconnect / Forget this PC** only when the saved authorization should be
removed. Clearing Android app data or uninstalling the app also removes it.

## Troubleshooting

- Confirm the PC and phone are on the same non-guest network.
- Confirm GELA is running and port `8765` is listening.
- Allow `Gela.exe` through Windows Firewall on private networks.
- Do not use a public IP address or router port forwarding.
- Generate a new pairing code if the displayed code expired or was already used.
- Some routers isolate Wi-Fi clients; disable client/AP isolation or use a normal
  private network.
