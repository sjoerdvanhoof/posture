# Releasing Houding

Houding uses two workflows with separate responsibilities:

- `Desktop checks` verifies every push and pull request and never publishes files.
- `Unsigned desktop release` runs only for a version tag, rebuilds the app, and creates an explicitly unsigned prerelease.

## Public downloads

Source and release downloads live together in the public `sjoerdvanhoof/posture` repository. The release workflow uses GitHub's short-lived built-in token and needs no personal access token or cross-repository configuration.

Create a protected GitHub Actions environment named `release` if manual approval before publishing is desired. Never put a GitHub token in the desktop application or Vercel client-side code.

## Connect the future website

Set the two values under `houding` in `package.json` before publishing a build:

```json
"houding": {
  "websiteUrl": "https://your-domain.example/download",
  "updateManifestUrl": "https://your-domain.example/releases/latest.json"
}
```

The Vercel site should serve `latest.json` without authentication and link its download buttons to this repository's public GitHub Release assets. Keep installers on GitHub Releases rather than committing them to the website repository.

Until `updateManifestUrl` is a valid HTTPS URL, automatic update checks remain disabled and manual checks explain that the download location is not configured.

## Publish a version

1. Update `package.json` to the intended semantic version, such as `0.1.4`.
2. Commit and push the tested change.
3. Create and push the matching tag:

   ```sh
   git tag v0.1.4
   git push origin v0.1.4
   ```

   Alternatively, run **Unsigned desktop release** manually from the Actions page. The workflow derives `v0.1.4` from `package.json` and performs the same validation.

4. Approve the protected `release` environment if approval is enabled.
5. Download the release through a browser on clean macOS and Windows machines and test installation.
6. Copy the generated `latest.json` to the website only after both installers pass the clean-machine test.

The workflow rejects a tag that does not exactly match `package.json`.

## Published assets

The release contains:

- Apple Silicon macOS DMG and ZIP
- Intel macOS DMG and ZIP
- Windows x64 NSIS installer
- Block maps produced by electron-builder
- `SHA256SUMS.txt`
- `latest.json`, validated by the application before an update is offered

Unsigned builds are always marked as prereleases. Do not remove that label until signing, notarization, and clean upgrade testing are in place.

## Later signing migration

Signing is intentionally absent for now. When certificates are available:

1. Put signing credentials only in the protected `release` environment.
2. Enable Developer ID signing, notarization, and stapling for macOS.
3. Sign the Windows executable, helper executables, uninstaller, and NSIS installer.
4. Test an upgrade from the previous signed version.
5. Only then replace manual download notifications with in-place automatic installation.

The app identifier (`nl.houding.app`) and product name must remain stable across this migration so user data and operating-system permissions continue to belong to the same application.
