import { readdir } from "node:fs/promises";
import path from "node:path";

const [repository, tag, directory = "release"] = process.argv.slice(2);
if (!repository || !/^[\w.-]+\/[\w.-]+$/.test(repository) || !tag || !/^v?\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/.test(tag)) throw new Error("Usage: create-release-metadata.ts owner/repository v1.2.3 [directory]");

const version = tag.replace(/^v/, "");
const files = (await readdir(directory, { withFileTypes: true })).filter(item => item.isFile()).map(item => item.name).sort();
const downloadable = files.filter(file => /\.(dmg|exe)$/.test(file));
if (downloadable.length === 0) throw new Error("No DMG or EXE release assets were found");

async function digest(file: string) {
  const hasher = new Bun.CryptoHasher("sha256");
  const contents = await Bun.file(path.join(directory, file)).arrayBuffer();
  hasher.update(contents);
  return hasher.digest("hex");
}

const checksums = new Map<string, string>();
for (const file of files.filter(item => /\.(dmg|exe|zip)$/.test(item))) checksums.set(file, await digest(file));
const assetUrl = (file: string) => `https://github.com/${repository}/releases/download/${tag}/${encodeURIComponent(file)}`;
const platforms: Record<string, { url: string; sha256: string; size: number }> = {};
for (const file of downloadable) {
  const platform = file.endsWith(".dmg") ? "darwin" : "win32";
  const architecture = file.includes("arm64") ? "arm64" : file.includes("x64") ? "x64" : null;
  if (!architecture) continue;
  platforms[`${platform}-${architecture}`] = { url: assetUrl(file), sha256: checksums.get(file)!, size: Bun.file(path.join(directory, file)).size };
}
if (Object.keys(platforms).length === 0) throw new Error("No architecture-specific installers were found");

const latest = { schemaVersion: 1, version, publishedAt: new Date().toISOString(), notesUrl: `https://github.com/${repository}/releases/tag/${tag}`, platforms };
await Bun.write(path.join(directory, "latest.json"), `${JSON.stringify(latest, null, 2)}\n`);
await Bun.write(path.join(directory, "SHA256SUMS.txt"), `${[...checksums].map(([file, hash]) => `${hash}  ${file}`).join("\n")}\n`);
console.log(`Created update metadata for ${Object.keys(platforms).join(", ")}`);
