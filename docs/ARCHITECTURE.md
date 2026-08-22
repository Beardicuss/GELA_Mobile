# Architecture

GELA Mobile is a React Native application built with Expo. It provides pairing,
secure credential storage, push-to-talk capture, manual text input, and a small
HTTP client for the local GELA Windows bridge.

```text
Tap to speak -> PC PCM stream -> Omnilingual ASR -----+
             -> Android speech provider (fast mode) --+-> Georgian transcript
Typed command ----------------------------------------+
                                                       v
Securely stored bearer token -> local HTTP / private HTTPS -> GELA Windows bridge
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

Sensitive mobile actions use `expo-local-authentication`. Shutdown, restart,
standby, token rotation, and paired-device revocation require a locally enrolled
strong biometric. This is an additional local-presence check; authorization is
still enforced by the authenticated PC bridge.

Token rotation replaces the current digest atomically and retains the previous
digest for a five-minute recovery window. Android saves the new token first and
then calls the confirmation endpoint, which removes the previous digest early.
The PC security audit is capped at 200 events and contains timestamps, event
types, and opaque device IDs only—never credentials or credential hashes.

Non-secret command history, favourites, and routines are stored separately with
AsyncStorage. History is capped at 80 entries, favourites at 24, and routines at
16. A routine contains two to six bounded transcript commands, executes them in
order, and stops when the bridge returns anything other than `executed`. Wake,
shutdown, restart, and standby actions are excluded from routines.

The live-status monitor polls authenticated `/v1/status` every ten seconds while
the app is active and pauses when Android backgrounds it. Two consecutive
failures trigger stable-ID LAN rediscovery before the PC is considered offline.
Only allowlisted transitions are recorded: link loss/restoration, entry to or
recovery from attention states, and changed execution status. Android banners
are independently opt-in per category and use privacy-preserving generic text.

Before sending a bearer token to an address learned from public UDP discovery,
the phone requires a one-time SHA-256 challenge proof derived from its saved
token digest, a fresh random nonce, and the phone's observed LAN address. This
prevents a device that merely copies the public bridge ID from redirecting
credentials to itself. The proof endpoint never receives or returns a token.

For different-network operation, the PC may publish the loopback bridge only
inside its Tailscale network using a private HTTPS Serve endpoint. The phone
learns that URL from an authenticated pairing or status response and stores it
with the existing PC record. Reconnection tries unique saved current, local,
and remote endpoints before authenticated LAN rediscovery. The remote endpoint
does not replace bearer-token authorization, and Gela does not use public
Funnel exposure or router port forwarding.

The view-only screen endpoint is deliberately narrower than the command API. It
accepts only authenticated requests received through the PC loopback proxy,
which excludes the cleartext LAN route, and requires a permission file that can
be granted from a biometrically confirmed paired phone over private HTTPS or
from the PC as a fallback and expires after 15 minutes. Each request captures one Windows frame, scales
it within 1280×720, encodes a bounded JPEG, and returns `no-store` headers. The
mobile viewer requests the next frame only after the previous image completes;
there is no input/control endpoint.

`src/localization.tsx` owns typed English and Georgian catalogues, active-locale
formatting, first-launch `expo-localization` detection, AsyncStorage persistence,
localized React Native text/input primitives, native alerts, and bounded dynamic
message patterns. `scripts/check-localization.mjs` parses the user-facing source
surfaces and fails validation when an audited English phrase is missing from the
catalogue. TypeScript's `Record<MessageKey, string>` contract enforces exact key
parity for Georgian. Interface selection never changes the `language: "ka"`
command payload or speech-recognition mode.

Because the native `android/` project is checked in, locale support is also kept
explicitly in `AndroidManifest.xml`, Gradle resource configuration, and
`res/xml/locales_config.xml`. The localization checker verifies those native
settings so a package/config update cannot silently remove EN or KA support.

The Transfer section calls authenticated clipboard and file endpoints only after
an explicit tap. Upload requests carry raw bytes plus a percent-encoded filename;
the PC sanitizes and stores them in its fixed inbox. Outbox listings expose only
regular files within the fixed PC folder. Downloads are written to temporary
Android cache and handed to the system save/open sheet. Both sides enforce a
25 MB per-file limit and never execute received content.

## Protocol endpoints

- `GET /v1/info`: unauthenticated bridge identity and protocol compatibility.
- `GET /v1/discovery/verify`: token-derived one-time proof before authenticated relocation.
- `POST /v1/pair`: one-time code exchange for device credentials.
- `GET /v1/status`: authenticated liveness and GELA runtime status.
- `POST /v1/recognition/audio`: authenticated bounded PCM transcription only.
- `POST /v1/commands/text`: authenticated bounded transcript submission.
- `GET /v1/devices`: authenticated redacted paired-device inventory.
- `POST /v1/devices/{deviceId}/revoke`: authenticated device revocation.
- `POST /v1/token/rotate`: rotate the calling device's bearer token.
- `POST /v1/token/confirm`: confirm secure persistence of the new token.
- `GET /v1/security/audit`: authenticated bounded security-event history.

The PC also answers the fixed `GELA_DISCOVER_V1` UDP probe on port `8766` with
its non-secret stable bridge ID, name, and current HTTP port. The phone matches
that ID before sending credentials to a relocated address. Discovery therefore
does not broadcast bearer tokens or command data.

Protocol version `1` is shared by the mobile app and Windows bridge.

## Repository layout

- `App.tsx`: application state and Cardinal-inspired interface.
- `src/bridge-client.ts`: normalization, timeouts, pairing, status, and commands.
- `src/connection-store.ts`: secure paired-PC persistence.
- `src/activity-store.ts`: capped local history, favourites, and routine rules.
- `src/use-live-status.ts`: foreground polling, failure debounce, and rediscovery.
- `src/notification-store.ts`: opt-in alert preferences.
- `src/status-notifications.ts`: Android permission, channel, and local banners.
- `src/transfer-client.ts`: explicit clipboard, upload, outbox, and download operations.
- `src/local-authentication.ts`: strong-biometric availability and protected-action prompts.
- `src/local-discovery.ts`: stable-identity reconnection after local IP changes.
- `src/screen-viewer.tsx`: private-HTTPS, view-only frame display and pause controls.
- `src/localization.tsx`: EN/KA catalogues, persistence, formatting, and localized primitives.
- `scripts/check-localization.mjs`: static catalogue-coverage regression check.
- `src/use-push-to-talk.ts`: Android speech-recognition lifecycle.
- `src/use-pc-push-to-talk.ts`: bounded PCM capture for PC-assisted recognition.
- `src/protocol.ts`: versioned request/response types.
- `src/theme.ts`: mobile design tokens.
- `assets/`: icon, adaptive icon, splash, and web favicon assets.
- `android/`: generated native Android project used for local APK builds.
