# Testing

Install dependencies and run the TypeScript validation:

```powershell
npm install
npm run check
```

Build the Android release with the configured disk-D toolchain:

```powershell
. .\scripts\android-env.ps1
$env:NODE_ENV = "production"
.\android\gradlew.bat -p android lintRelease assembleRelease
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
9. Run a command, open Activity, repeat it, and add/remove it as a favourite.
10. Create a two-command routine and confirm both execute in order.
11. Confirm a routine stops when a command is not understood.
12. Confirm wake, shutdown, restart, and standby phrases are rejected by the
    routine editor.
13. Clear history and confirm favourites and routines remain available.
14. Open Activity and verify live worker/microphone/model/catalogue status.
15. Disable Wi-Fi or stop Gela; confirm two failed checks produce one offline
    event, then restore it and confirm one recovery event.
16. Enable each alert category, accept Android permission, and verify its local
    banner appears only after a subsequent matching status transition.
17. Background Gela Mobile and confirm foreground polling pauses.
18. Confirm completed-action notification text does not reveal command details.
19. Under Activity → Transfer, copy Georgian text phone-to-PC and PC-to-phone.
20. Upload one document and one photo; confirm each appears in the PC inbox and
    is not opened automatically.
21. Place a test file in the PC outbox, refresh mobile, and use Android's sheet
    to save/open it.
22. Confirm files larger than 25 MB are rejected and no file outside the fixed
    inbox/outbox becomes visible.
23. Open Security and confirm the current phone and any other paired phones are
    listed without credentials or full audit details containing secrets.
24. Rotate this phone's token with biometric confirmation, reconnect, and
    confirm commands still work without pairing again.
25. Revoke a second test phone and confirm its saved token immediately receives
    HTTP 401 while the current phone remains connected.
26. Revoke the current phone, confirm its saved PC record is removed locally,
    and pair it again with a fresh one-time code.
27. Verify shutdown, restart, and standby require a successful biometric prompt
    after the destructive-action warning.
28. Install and sign into Tailscale on both devices, enable encrypted remote
    access in the PC connection window, and confirm Mobile shows REMOTE ACCESS
    as READY after an authenticated local status check.
29. Disable phone Wi-Fi and confirm reconnect selects PRIVATE HTTPS over mobile
    data, while typed and push-to-talk commands still receive structured results.
30. Restore local Wi-Fi, stop Tailscale on the phone, and confirm Gela falls back
    to the saved local address without pairing again.
31. Confirm neither router port forwarding nor Tailscale Funnel is enabled, and
    confirm remote Wake-on-LAN is not advertised as available.
32. Confirm View PC screen refuses to start without a private HTTPS address,
    then grants 15 minutes only after successful phone biometric authorization.
33. Grant permission on the PC and verify the viewer refreshes bounded frames
    over mobile data, supports pause/resume, and sends no input to Windows.
34. Revoke permission and confirm subsequent frames receive HTTP 403; wait for
    expiry and verify the same automatic denial.
35. Try the screen endpoint through the LAN HTTP address and confirm it is
    rejected even with a valid bearer token.
36. Clear app data with Android set to Georgian and confirm first launch selects
    KA; repeat with a non-Georgian device locale and confirm EN is selected.
37. Switch EN → KA, restart the app, and confirm the choice persists without
    changing Georgian command recognition or the paired PC token.
38. Inspect pairing, Command, Activity, Computers, Security, screen viewer,
    alerts, notification channel, accessibility labels, dates, and file sizes in
    both languages.
39. Run `npm run check:localization` and confirm every audited user-facing phrase
    is covered and TypeScript reports no EN/KA catalogue-key mismatch.
40. Inspect the merged release manifest and confirm the production APK contains
    no Expo development launcher, overlay permission, camera permission, or
    write-storage permission.

Never publish test access tokens, private IP addresses, device identifiers, APK
signing keys, or screenshots containing temporary pairing codes.
