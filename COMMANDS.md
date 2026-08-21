# Mobile commands

GELA Mobile sends Georgian voice transcripts and typed commands to the same
allowlisted resolver used by GELA on Windows. The Windows application decides
whether a command is recognized and safe to execute.

Examples include:

```text
გელა გახსენი სთიმი
გელა გახსენი ქრომი
გელა დახურე სთიმი
გელა გაზარდე ხმა
გელა შეამცირე ხმა
```

The `გელა` wake prefix is accepted from mobile input and removed by the Windows
resolver before intent matching. Typed commands and voice transcripts use the
same endpoint and authorization token.

The phone does not implement commands itself. Supported phrases therefore track
the paired PC version. See the desktop project's
[command reference](https://github.com/Beardicuss/GELA/blob/main/COMMANDS.md)
for the complete current list.

Arbitrary shell commands, file deletion, shutdown/restart, and unregistered
application targets are not accepted by the mobile bridge.
