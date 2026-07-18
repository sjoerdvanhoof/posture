export interface ReleaseAsset {
  url: string;
  sha256: string;
  size: number;
}

export interface UpdateManifest {
  schemaVersion: 1;
  version: string;
  publishedAt: string;
  notesUrl: string;
  platforms: Partial<Record<`${"darwin" | "win32"}-${"arm64" | "x64"}`, ReleaseAsset>>;
}

const VERSION_PATTERN = /^(?:v)?(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-([0-9A-Za-z.-]+))?$/;
const SHA256_PATTERN = /^[a-f0-9]{64}$/i;

function parseVersion(version: string) {
  const match = VERSION_PATTERN.exec(version);
  if (!match) return null;
  return {
    core: [Number(match[1]), Number(match[2]), Number(match[3])] as const,
    prerelease: match[4]?.split(".") ?? [],
  };
}

export function compareVersions(left: string, right: string) {
  const a = parseVersion(left);
  const b = parseVersion(right);
  if (!a || !b) throw new Error("Invalid semantic version");
  for (let index = 0; index < 3; index++) {
    if (a.core[index] !== b.core[index]) return a.core[index]! > b.core[index]! ? 1 : -1;
  }
  if (a.prerelease.length === 0 || b.prerelease.length === 0) {
    return a.prerelease.length === b.prerelease.length ? 0 : a.prerelease.length === 0 ? 1 : -1;
  }
  const length = Math.max(a.prerelease.length, b.prerelease.length);
  for (let index = 0; index < length; index++) {
    const ai = a.prerelease[index]; const bi = b.prerelease[index];
    if (ai === undefined || bi === undefined) return ai === bi ? 0 : ai === undefined ? -1 : 1;
    if (ai === bi) continue;
    const an = /^\d+$/.test(ai); const bn = /^\d+$/.test(bi);
    if (an && bn) return Number(ai) > Number(bi) ? 1 : -1;
    if (an !== bn) return an ? -1 : 1;
    return ai > bi ? 1 : -1;
  }
  return 0;
}

function isHttpsUrl(value: unknown): value is string {
  if (typeof value !== "string") return false;
  try { return new URL(value).protocol === "https:"; } catch { return false; }
}

export function parseUpdateManifest(value: unknown): UpdateManifest {
  if (!value || typeof value !== "object") throw new Error("Invalid update manifest");
  const manifest = value as Partial<UpdateManifest>;
  if (manifest.schemaVersion !== 1 || !parseVersion(String(manifest.version)) || !manifest.publishedAt || Number.isNaN(Date.parse(manifest.publishedAt)) || !isHttpsUrl(manifest.notesUrl) || !manifest.platforms || typeof manifest.platforms !== "object") throw new Error("Invalid update manifest");
  for (const [key, asset] of Object.entries(manifest.platforms)) {
    if (!/^(darwin|win32)-(arm64|x64)$/.test(key) || !asset || typeof asset !== "object") throw new Error("Invalid update asset");
    const item = asset as Partial<ReleaseAsset>;
    if (!isHttpsUrl(item.url) || typeof item.sha256 !== "string" || !SHA256_PATTERN.test(item.sha256) || typeof item.size !== "number" || !Number.isSafeInteger(item.size) || item.size <= 0) throw new Error("Invalid update asset");
  }
  return manifest as UpdateManifest;
}
