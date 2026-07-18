# Installing unsigned beta builds

Unsigned Houding builds are intended for informed testers. macOS bundles are ad-hoc signed to protect their internal integrity, but that signature does not identify the developer and is not notarization. The exact operating-system wording changes over time; capture fresh screenshots from each release on clean machines before documenting the public experience.

## macOS

Gatekeeper will normally say that Apple cannot verify the developer or cannot verify that Houding is free of malware. A tester who trusts the download generally has to attempt to open it, then use **System Settings → Privacy & Security → Open Anyway** and confirm the exception.

Some organization-managed Macs prohibit this override. Do not suggest disabling Gatekeeper globally and do not ask users to remove quarantine attributes in Terminal.

## Windows

Microsoft Defender SmartScreen will commonly display **Windows protected your PC** and identify the publisher as **Unknown publisher**. A tester may need to choose **More info → Run anyway**, followed by a User Account Control confirmation.

Do not claim that checksums remove these warnings. Checksums allow a careful user to verify a download but do not establish publisher identity.

## Clean-machine release test

For every release:

1. Download through a normal browser, rather than opening the local CI output.
2. Record the full browser, Gatekeeper, SmartScreen, and installation flow.
3. Confirm the installed app can access the camera after user consent.
4. Confirm calibration persists after installing the new version over the old version.
5. Confirm uninstall behavior and that user data handling matches the documented policy.

Signing can later remove most warning friction, but the unsigned path must remain accurately documented for older prereleases.
