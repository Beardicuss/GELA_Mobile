# Architecture

GELA Mobile is a React Native application built with Expo. It provides pairing,
secure credential storage, push-to-talk capture, manual text input, and a small
HTTP client for the local GELA Windows bridge.

```text
Tap to speak -> Android speech provider -> Georgian transcript
                                            |
Typed command ------------------------------+
                                            v
Securely stored bearer token -> local HTTP request -> GELA Windows bridge
                                                     -> command resolver
                                                     -> allowlisted action
                                                     -> structured response
```

## Trust boundary

The Android app is a client, not the command authority. It cannot send an action
identifier, executable path, URI, or shell fragment for direct execution. It
sends a bounded transcript and language code. GELA on Windows authenticates the
token, resolves the transcript, enforces its allowlist, performs the action, and
returns a structured status.

Pairing uses a single-use, short-lived six-digit code. On success the PC issues
a random device ID and bearer token. The phone stores the paired-computer record
with `expo-secure-store`; the PC stores the corresponding token record in its
local GELA data directory.

## Protocol endpoints

- `GET /v1/info`: unauthenticated bridge identity and protocol compatibility.
- `POST /v1/pair`: one-time code exchange for device credentials.
- `GET /v1/status`: authenticated liveness and GELA runtime status.
- `POST /v1/commands/text`: authenticated bounded transcript submission.

Protocol version `1` is shared by the mobile app and Windows bridge.

## Repository layout

- `App.tsx`: application state and Cardinal-inspired interface.
- `src/bridge-client.ts`: normalization, timeouts, pairing, status, and commands.
- `src/connection-store.ts`: secure paired-PC persistence.
- `src/use-push-to-talk.ts`: Android speech-recognition lifecycle.
- `src/protocol.ts`: versioned request/response types.
- `src/theme.ts`: mobile design tokens.
- `assets/`: icon, adaptive icon, splash, and web favicon assets.
- `android/`: generated native Android project used for local APK builds.
