# GELA Mobile roadmap

The roadmap records direction, not a promise of dates. Reliable local control
and safe authentication take priority over adding broad remote-access features.

## Current foundation

- Android companion interface with Cardinal-inspired crimson styling.
- One-time local pairing and secure remembered-PC credentials.
- Authenticated command submission over local Wi-Fi.
- Georgian push-to-talk and manual text commands.
- Saved-PC liveness check and reconnect flow.

## Planned

1. Improve Georgian mobile recognition through provider evaluation and optional
   PC-side audio transcription experiments.
2. Add clearer connection diagnostics for firewall and Wi-Fi isolation failures.
3. Add explicit paired-device revocation controls to GELA on Windows.
4. Add protocol compatibility and migration tests.
5. Establish production Android signing and reproducible release publishing.
6. Evaluate local discovery without weakening explicit pairing or authentication.

## Out of scope

- Public-internet exposure of the local HTTP bridge.
- Arbitrary shell or executable-path submission.
- Continuous background microphone capture.
- Treating voice as an authentication factor.
