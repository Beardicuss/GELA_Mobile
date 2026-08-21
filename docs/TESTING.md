# Testing

Install dependencies and run the TypeScript validation:

```powershell
npm install
npm run check
```

Build the Android release with the configured disk-D toolchain:

```powershell
. .\scripts\android-env.ps1
.\android\gradlew.bat -p android assembleRelease
```

## Manual verification

1. Start GELA on Windows and open its mobile-connection tray window.
2. Pair using the displayed address and temporary code.
3. Confirm a typed Georgian application command executes on the PC.
4. Confirm push-to-talk captures and submits a Georgian transcript.
5. Close and reopen the mobile app; it should reconnect without another code.
6. Stop GELA on Windows; the phone should retain the PC as saved but offline.
7. Restart GELA and use the reconnect action; commands should work again.
8. Forget the PC and confirm the pairing screen returns.

Never publish test access tokens, private IP addresses, device identifiers, APK
signing keys, or screenshots containing temporary pairing codes.
