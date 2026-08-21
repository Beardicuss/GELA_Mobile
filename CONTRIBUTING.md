# Contributing to GELA Mobile

Thank you for helping improve GELA Mobile. The project focuses on dependable,
short-command control of a paired GELA Windows PC in Georgian.

## Before opening a change

1. Search existing issues and pull requests.
2. Open an issue before a large protocol, authentication, or native-module change.
3. Do not include APKs, SDKs, build caches, signing keys, credentials, private IP
   addresses, device IDs, access tokens, logs, or personal screenshots.
4. Keep execution authority and command allowlisting on the Windows host.
5. Consult the exact Expo SDK 57 documentation before changing Expo/native APIs.

## Development setup

```powershell
npm install
npm run check
npm run android
```

## Pull requests

- Keep each pull request focused.
- Add or update validation for behavior changes.
- Run TypeScript checks and an appropriate Android build.
- Update `CHANGELOG.md` under **Unreleased** when behavior changes.
- Explain any new network access, permission, background behavior, dependency, or
  protocol change.
- Preserve Georgian text as UTF-8.

By submitting a contribution, you agree to the contribution terms in
`LICENSE.md` and the community expectations in `CODE_OF_CONDUCT.md`.
