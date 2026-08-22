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
გაიღვიძე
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

`გაიღვიძე` is handled directly by the Android app. After the phone has connected
to the updated PC bridge at least once, it stores the PC adapter addresses and
sends Wake-on-LAN magic packets over the local Wi-Fi. The PC firmware and
network adapter must have Wake-on-LAN enabled; wired Ethernet is the most
reliable configuration.

## Favourites and routines

Any recent command can be saved as a favourite and run again from Activity.
Routines contain two to six ordinary commands and run them sequentially through
the paired PC's existing allowlisted resolver. A routine stops immediately if a
command is rejected, fails, or is not understood. For safety, `გაიღვიძე` and the
three power commands cannot be included in routines; they remain available as
individual, explicitly initiated actions.
