# Mobile commands

GELA Mobile sends Georgian voice transcripts and typed commands to the same
allowlisted resolver used by GELA on Windows. Because the user explicitly taps
the microphone or Send button, the `გელა` wake word is not required on mobile.
The Windows application still decides whether a command is recognized and safe
to execute.

Examples include:

```text
გახსენი სთიმი
გახსენი ქრომი
დახურე სთიმი
გამორთე კომპიუტერი
დაარესტარტე კომპიუტერი
დააძინე კომპიუტერი
```

The `გელა` wake prefix remains accepted for convenience and is removed by the
Windows resolver before intent matching. Typed commands and voice transcripts
use the same endpoint and authorization token.

The phone does not implement commands itself. Supported phrases therefore track
the paired PC version. See the desktop project's
[command reference](https://github.com/Beardicuss/GELA/blob/main/COMMANDS.md)
for the complete current list.

Arbitrary shell commands, file deletion, and unregistered application targets
are not accepted by the mobile bridge. Power control is limited to the three
fixed phrases listed above. The mobile app displays a confirmation dialog before
transmitting any of them.
