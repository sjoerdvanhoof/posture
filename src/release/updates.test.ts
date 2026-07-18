import { describe, expect, test } from "bun:test";
import { compareVersions, parseUpdateManifest } from "./updates";

describe("release updates", () => {
  test("compares stable and prerelease semantic versions", () => {
    expect(compareVersions("0.1.4", "0.1.3")).toBe(1);
    expect(compareVersions("0.1.4-beta.2", "0.1.4-beta.1")).toBe(1);
    expect(compareVersions("0.1.4", "0.1.4-beta.2")).toBe(1);
    expect(compareVersions("1.0.0", "1.0.0")).toBe(0);
  });

  test("validates a platform release manifest", () => {
    const manifest = parseUpdateManifest({ schemaVersion: 1, version: "0.2.0", publishedAt: "2026-07-12T12:00:00Z", notesUrl: "https://example.com/releases/0.2.0", platforms: { "darwin-arm64": { url: "https://example.com/Houding.dmg", sha256: "a".repeat(64), size: 42 } } });
    expect(manifest.version).toBe("0.2.0");
  });

  test("rejects insecure or malformed manifests", () => {
    expect(() => parseUpdateManifest({ schemaVersion: 1, version: "0.2", publishedAt: "today", notesUrl: "http://example.com", platforms: {} })).toThrow();
  });
});
