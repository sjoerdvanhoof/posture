# Update manifest contract

Houding performs no update request by default. A user must enable automatic checks, or explicitly select **Check now**. Camera images, landmarks, calibration, device identifiers, and preferences are never included in the request.

The configured HTTPS endpoint must return a document shaped like this:

```json
{
  "schemaVersion": 1,
  "version": "0.1.4",
  "publishedAt": "2026-07-12T12:00:00.000Z",
  "notesUrl": "https://example.com/releases/0.1.4",
  "platforms": {
    "darwin-arm64": {
      "url": "https://example.com/Houding-0.1.4-mac-arm64.dmg",
      "sha256": "64 lowercase hexadecimal characters",
      "size": 123456789
    },
    "darwin-x64": {
      "url": "https://example.com/Houding-0.1.4-mac-x64.dmg",
      "sha256": "64 lowercase hexadecimal characters",
      "size": 123456789
    },
    "win32-x64": {
      "url": "https://example.com/Houding-0.1.4-x64.exe",
      "sha256": "64 lowercase hexadecimal characters",
      "size": 123456789
    }
  }
}
```

The desktop application requires HTTPS, validates every field, applies an eight-second timeout, and offers only the asset matching the current operating system and CPU architecture. It does not download or execute the installer itself.

The Vercel response should use `Content-Type: application/json`, short cache freshness while publishing, and then a modest cache lifetime. Publish this file last so users are never directed to assets that have not finished uploading.
