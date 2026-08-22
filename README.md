<p align="center">
  <img src="assets/icon.png" width="320" alt="GELA Mobile — local Wi-Fi command unit for GELA on Windows">
</p>

<h1 align="center">GELA Mobile</h1>

<p align="center">Voice and text control for your GELA Windows PC over local Wi-Fi or an encrypted private network</p>

[![Android](https://img.shields.io/badge/platform-Android-3DDC84)](https://github.com/Beardicuss/GELA_Mobile)
[![Expo SDK 57](https://img.shields.io/badge/Expo%20SDK-57-000020)](https://docs.expo.dev/versions/v57.0.0/)
[![License: Source Available](https://img.shields.io/badge/license-source--available-orange)](LICENSE.md)

GELA Mobile is the Android companion for the
[GELA Windows voice controller](https://github.com/Beardicuss/GELA). It sends
short Georgian voice or typed commands directly to a paired Windows PC over the
local network. It is a remote command surface, not a conversational assistant.

GELA is designed and developed by
[Softcurse Systems](https://softcurse-website.pages.dev/).

## Project documentation

- [Installation and pairing](INSTALLATION.md)
- [Mobile commands](COMMANDS.md)
- [Architecture](docs/ARCHITECTURE.md)
- [Testing](docs/TESTING.md)
- [Roadmap](ROADMAP.md)
- [Contributing](CONTRIBUTING.md)
- [Support](SUPPORT.md)
- [Security policy](SECURITY.md)
- [Changelog](CHANGELOG.md)
- [Code of conduct](CODE_OF_CONDUCT.md)
- [License](LICENSE.md)
- [Third-party notices](THIRD_PARTY_NOTICES.md)

## What it does

- Pairs with GELA on Windows using a temporary six-digit code.
- Stores the PC address and access token in Android secure storage.
- Reconnects to the remembered PC without requiring a new code.
- Remembers multiple PCs and switches between them from a separate Computers view.
- Automatically rediscovers a saved PC when its local DHCP address changes.
- Fails over between local Wi-Fi and an authenticated Tailscale HTTPS address for control from another internet connection.
- Shows a rate-limited, view-only PC screen through private HTTPS after biometric authorization on a paired phone or optional PC-side approval; permission expires after 15 minutes.
- Provides complete English and Georgian interface catalogues with a saved EN / KA header switcher and first-launch Android locale detection.
- Keeps private command history and reusable favourites locally on the phone.
- Creates bounded two-to-six-command routines that stop on the first failure.
- Shows authenticated live Gela worker, microphone, model, and catalogue health.
- Offers opt-in local alerts for connection, attention, and completed-action changes.
- Exchanges clipboard text explicitly in either direction.
- Transfers one selected file/photo through protected 25 MB PC inbox/outbox folders.
- Requires biometric confirmation for PC power actions and mobile security changes.
- Lists and revokes paired mobile devices, rotates this phone's token safely, and displays the PC's bounded security audit.
- Offers accurate PC-assisted Georgian recognition and an Android fast mode.
- Accepts tapped voice and typed commands without requiring the `გელა` wake word.
- Wakes a remembered PC on the local network with `გაიღვიძე` and Wake-on-LAN.
- Sends recognized or manually typed commands to the PC.
- Displays the PC's structured execution response.
- Keeps remote traffic inside an end-to-end encrypted private network; no router port forwarding is used.

The Windows host remains authoritative. The phone cannot execute a shell command
or directly control Windows; it can only submit bounded text to the GELA bridge,
which resolves it through GELA's allowlisted command engine.

## Requirements

- Android 7.0 or newer (API 24+).
- A Windows PC running a mobile-bridge-enabled GELA build.
- Both devices on the same local network, or Android 8+ with both devices signed into the same Tailscale network for remote access.
- A compatible Android speech-recognition service for voice input.

PC-assisted mode sends only the explicitly tapped, bounded command recording to
the paired PC's offline Omnilingual model. Android fast mode uses the speech
service installed on the phone. A transcript that is not understood is placed
in the manual field for correction and resubmission.

Automatic rediscovery uses a small local UDP identity announcement on port
`8766`; command and recognition traffic remains authenticated on port `8765`.
Only the PC's non-secret stable identity and current address are announced.

Command history, favourites, and routines use application-local Android storage
and are not sent anywhere except when the user explicitly runs a command. Access
tokens remain separate in Android secure storage. Routines execute sequentially
through the same allowlisted endpoint; wake and power commands cannot be added
to a routine.

Live health polling runs every ten seconds only while Gela Mobile is in the
foreground. After two failed checks it attempts stable-ID rediscovery before
marking the PC offline. Selected Android alerts are disabled by default and
require notification permission. Their lock-screen text does not include the
command or execution detail; exact status remains inside the app's local feed.

Transfer controls live under **Activity → Transfer**. Clipboard contents are
never monitored. A phone upload is selected explicitly and stored without being
opened in the PC's Gela inbox. Mobile downloads can see only regular files that
the PC user deliberately placed in Gela's outbox; Android's system share/save
sheet selects the final phone destination.

Security controls live in the separate **Security** view so the command deck
stays compact. The PC stores only SHA-256 token digests, while Android stores
the bearer token with SecureStore. Rotation keeps the previous token valid for
at most five minutes until Android confirms the replacement was saved, avoiding
an accidental lockout if the final confirmation packet is lost. Audit records
are capped at 200 events and never contain bearer tokens or token hashes.

Screen viewing is launched from **Computers → View PC screen**, outside the main
command deck. It is view-only and requires a configured private HTTPS address,
the paired bearer token, and an explicit biometric 15-minute permission from the phone (with PC approval retained as a fallback) in the PC Mobile
connection window. Frames are bounded to 1280×720, rate-limited, marked
`no-store`, and never written to Gela's command history. Local cleartext HTTP is
rejected for this sensitive endpoint.

Interface language is independent from command language. The compact **EN / KA**
switcher in the header changes navigation, pairing, diagnostics, alerts,
notifications, errors, accessibility labels, date formatting, transfers,
security, and screen-viewer controls. First launch selects Georgian only when
Android's preferred language is Georgian; later launches preserve the explicit
selection. Georgian voice/text commands continue to use the same command
protocol in either interface language.

## Development

Install Node.js, then run:

```powershell
npm install
npm run check
npm run android
```

The project targets Expo SDK 57 and React Native 0.86. Use the exact
[Expo SDK 57 documentation](https://docs.expo.dev/versions/v57.0.0/) when
changing native modules or configuration.

The local Android toolchain used by this project can be configured with:

```powershell
. .\scripts\android-env.ps1
.\android\gradlew.bat -p android assembleRelease
```

The generated release APK is written under
`android/app/build/outputs/apk/release/`. Release artifacts, local SDKs, Gradle
caches, signing keys, and paired-device credentials must not be committed.

## Privacy and network behavior

GELA Mobile does not continuously listen. Speech recognition starts only after
the user taps the voice control. The recognized transcript is sent to the
explicitly paired PC. The app does not upload the GELA command catalog, Windows
logs, access token, or passive microphone audio to the GELA project.

Android's speech-recognition provider may process voice locally or through its
own network service. That behavior is controlled by the provider and device,
not by GELA. Use typed commands when provider-side processing is undesirable.

The local bridge uses HTTP on the private LAN. Optional remote access uses
Tailscale's private network plus an HTTPS Serve endpoint that proxies only to
Gela on `127.0.0.1:8765`. Both routes retain the same random bearer-token
authentication. Gela never enables Tailscale Funnel and port `8765` must not be
forwarded or exposed to the public internet.
