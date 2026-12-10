# Changelog

All notable changes are recorded here. Versions follow semantic versioning where
practical.

## Unreleased

- Replaced the standby command with `დაიძინე` and accept the Georgian speech
  recognizer's spaced `დაი ძინე` transcript as the same protected action.
- Keep Wake-on-LAN available while the PC bridge is offline through a dedicated
  command-screen action, repeated magic packets, and automatic reconnection.

### Added

- Complete typed English and Georgian mobile-interface catalogues with a compact saved EN / KA switcher.
- Biometric remote authorization and immediate revocation of the 15-minute view-only PC screen permission.
- Primary-monitor screen viewing by default with an optional all-screens toggle for multi-monitor PCs.
- Automatic landscape Screen View with full-screen imagery and compact overlay controls; closing it restores portrait mode.
- First-launch Android locale detection, localized alerts/notifications/accessibility text/date and size formatting, and static catalogue-coverage validation.
- Private-HTTPS, view-only PC screen viewer with bounded sequential JPEG frames.
- Explicit, automatically expiring PC permission plus pause/refresh controls and no remote input path.
- Optional different-network control through a private Tailscale HTTPS endpoint, with no public bridge exposure.
- Automatic failover between saved local Wi-Fi and encrypted remote addresses.
- Authenticated remote-address learning plus active-route and remote-readiness diagnostics.
- Dedicated Security view with strong-biometric confirmation for power commands, token rotation, and paired-device revocation.
- Recoverable bearer-token rotation with phone-side save confirmation and a five-minute automatic grace expiry.
- Redacted paired-device inventory and bounded PC security audit with no stored token material.
- Token-derived rediscovery proof before credentials are sent to a relocated LAN address.
- Focused Status, Commands, and Transfer subsections inside Activity.
- Explicit bidirectional clipboard text exchange.
- Protected single-file/photo upload to the PC inbox and outbox download through Android's save/open sheet.
- Filename sanitization and matching 25 MB transfer limits on mobile and PC.
- Authenticated foreground polling for Gela worker, microphone, models, and catalogue health.
- Debounced health failures with automatic stable-ID rediscovery before offline status.
- Local allowlisted status-event feed for connection, attention, and execution changes.
- Disabled-by-default Android alerts with independent category preferences and private banner text.
- Private, capped on-device command history with repeat controls.
- Reusable favourite commands in a separate Activity view.
- Bounded two-to-six-command routines with sequential stop-on-failure behavior.
- Routine safety rules that exclude wake and PC power actions.
- Stable-ID UDP rediscovery when a saved PC's DHCP address changes.
- Multiple securely remembered PCs and a separate Computers/diagnostics view.
- Selectable PC-assisted Georgian recognition and Android fast recognition.
- Manual transcript correction after an unrecognized command.
- Local-network Wake-on-LAN with the mobile command `გაიღვიძე`.
- Wake-word-free mobile voice and text commands after explicit tap/send input.
- Fixed Georgian shutdown, restart, and standby command documentation.
- Confirmation dialog before a mobile power command is transmitted.

### Changed

- Removed the Expo development client and its overlay capability from release builds.
- Removed unused camera and write-storage permissions from the merged Android manifest.
- Corrected Android 7–12 splash-resource compatibility and Windows SDK path escaping found by release lint.

### Planned

- Production Android signing and release automation.
- Expanded connection diagnostics and paired-device management.

## 1.0.0 - 2026-08-21

### Added

- Cardinal-inspired Android command interface.
- Local Wi-Fi pairing with the GELA Windows mobile bridge.
- Temporary six-digit pairing codes and bearer-token authentication.
- Secure remembered-PC storage and authenticated reconnect checks.
- Georgian push-to-talk using the installed Android speech service.
- Manual Georgian text commands and structured GELA responses.
- Cleartext private-LAN support for the authenticated local bridge.
