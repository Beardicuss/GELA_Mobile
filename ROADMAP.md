# GELA Mobile roadmap

The roadmap records direction, not a promise of dates. Reliable control,
privacy, and safe authentication take priority over feature count. Secondary
features live in focused screens so the primary voice/text command deck stays
clean.

## Current foundation

- Android companion interface with Cardinal-inspired crimson styling.
- One-time local pairing and secure remembered-PC credentials.
- Authenticated voice and text commands over local Wi-Fi.
- Wake-word-free push-to-talk and manual input.
- Remembered-PC reconnection and local Wake-on-LAN.
- PC-assisted Georgian recognition with Android fast/offline fallback.
- Stable-ID local rediscovery, multiple remembered PCs, and connection diagnostics.
- Foreground live Gela health, local status events, and opt-in selected alerts.
- Biometric confirmation, paired-device revocation, recoverable token rotation, and local PC security audit.

## Master implementation plan

1. **Better Georgian recognition** *(implemented; device validation in progress)*
   - Add PC-assisted transcription for recorded mobile audio.
   - Keep Android speech recognition as an optional fast mode.
   - Support transcript review/correction and low-confidence alternatives.
2. **Computer management and diagnostics** *(implemented; device validation in progress)*
   - Remember and switch between multiple PCs.
   - Show online, sleeping, and unavailable states.
   - Automatically rediscover a saved PC when DHCP changes its local IP address.
   - Explain firewall, Wi-Fi isolation, authentication, and routing failures.
3. **History, favourites, and routines** *(implemented; device validation in progress)*
   - Store private local command history and allow repeat/favourite actions.
   - Create and run bounded multi-command routines.
4. **Live status and selected notifications** *(implemented; device validation in progress)*
   - Display PC/GELA health and opt-in, allowlisted notifications.
5. **Clipboard and file transfer** *(implemented; device validation in progress)*
   - Add explicit clipboard exchange and protected file/photo transfer.
6. **Security and paired-device management** *(implemented; device validation in progress)*
   - Add biometric confirmation, device revocation, token rotation, and audit history.
7. **Different internet connections** *(implemented; device validation in progress)*
   - Use Tailscale's encrypted private network and private HTTPS Serve endpoint.
   - Preserve local operation and fail over between saved local and remote routes.
   - Never expose the Gela bridge through router forwarding or Funnel.
8. **Remote screen viewing and optional control** *(view-only implemented; device validation in progress)*
   - Add a private-HTTPS, bounded, adaptive screen feed in a separate fullscreen view.
   - Require a time-limited permission on the PC and reject the cleartext LAN route.
   - Keep touch/keyboard/mouse control deferred until it has a separate explicit permission and safety design.
8.5. **English and Georgian mobile interface** *(implemented; device validation in progress)*
   - Move every visible mobile string and accessibility label into typed `en` and `ka` catalogues.
   - Add a compact saved EN / KA switcher in the app header.
   - Default to the Android locale on first launch and preserve the user's explicit selection.
   - Localize alerts, diagnostics, errors, empty states, notifications, dates, and screen-viewer controls without changing command language behavior.
   - Add catalogue parity checks so neither language can ship with missing keys.

## Interface structure

- **Command** — current voice/text command deck.
- **Computers** — saved PCs, wake, connection state, and diagnostics.
- **Activity** — history, transfers, and selected notifications.
- **Security** — biometric protection, token rotation, paired devices, and audit history.

## Out of scope

- Direct public-internet exposure of the local HTTP bridge.
- Arbitrary shell or executable-path submission.
- Continuous background microphone capture.
- Treating voice as an authentication factor.
