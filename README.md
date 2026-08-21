<p align="center">
  <img src="assets/icon.png" width="320" alt="GELA Mobile — local Wi-Fi command unit for GELA on Windows">
</p>

<h1 align="center">GELA Mobile</h1>

<p align="center">Voice and text control for your GELA Windows PC over local Wi-Fi</p>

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
- Captures Georgian speech with the phone's installed speech-recognition service.
- Accepts tapped voice and typed commands without requiring the `გელა` wake word.
- Sends recognized or manually typed commands to the PC.
- Displays the PC's structured execution response.
- Keeps the command channel on the local Wi-Fi network.

The Windows host remains authoritative. The phone cannot execute a shell command
or directly control Windows; it can only submit bounded text to the GELA bridge,
which resolves it through GELA's allowlisted command engine.

## Requirements

- Android 7.0 or newer (API 24+).
- A Windows PC running a mobile-bridge-enabled GELA build.
- Both devices connected to the same local network.
- A compatible Android speech-recognition service for voice input.

Voice recognition quality is determined partly by the speech service installed
on the phone. Manual commands use the same secure PC command path and remain
available when mobile Georgian recognition is inaccurate.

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

The current local bridge uses HTTP on the private LAN and authenticates requests
with a random bearer token established by the one-time pairing code. Do not
expose port `8765` to the public internet.
