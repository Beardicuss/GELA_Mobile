# Security policy

## Supported versions

Security fixes are applied to the latest released GELA Mobile version. Older
builds may be asked to upgrade before a report is investigated.

## Reporting a vulnerability

Do not open a public issue for a vulnerability. Contact Softcurse Systems
privately through https://softcurse-website.pages.dev/ and include:

- affected mobile and Windows GELA versions;
- Android and Windows versions;
- reproducible steps or a minimal proof of concept;
- expected impact; and
- whether tokens, private network information, or personal data were exposed.

Allow reasonable time for investigation and coordinated remediation before
public disclosure.

## Security boundaries

- The pairing code is temporary, single-use, and not a long-term password.
- The bearer token must remain in Android secure storage and must never appear in
  logs, screenshots, analytics, crash reports, or source control.
- The PC bridge must remain on a trusted private network. Never forward port
  `8765` from a router or expose it directly to the internet.
- All execution remains subject to the Windows GELA command allowlist.
- Mobile input must never become a shell, URI, filesystem-path, or executable
  passthrough.
- Production releases require a protected Android signing key; debug keys are not
  suitable for public distribution.
