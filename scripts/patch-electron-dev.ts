// The packaged app gets NSCameraUseContinuityCameraDeviceType through the
// electron-builder extendInfo, but `bun run dev` launches the stock Electron
// binary whose Info.plist lacks it. Without the key, macOS refuses to start
// iPhone Continuity Camera capture, so getUserMedia fails with
// NotReadableError even though the iPhone shows up in the device list.
import { $ } from "bun";

export {};
if (process.platform !== "darwin") process.exit(0);

const plist = "node_modules/electron/dist/Electron.app/Contents/Info.plist";
if (!(await Bun.file(plist).exists())) process.exit(0);

const current = await $`plutil -extract NSCameraUseContinuityCameraDeviceType raw ${plist}`.nothrow().quiet();
if (current.exitCode === 0 && current.stdout.toString().trim() === "true") process.exit(0);

await $`plutil -replace NSCameraUseContinuityCameraDeviceType -bool true ${plist}`;
// Editing Info.plist invalidates the ad-hoc signature; re-sign or macOS kills the app.
await $`codesign --force --deep --sign - node_modules/electron/dist/Electron.app`.quiet();
console.log("Patched dev Electron with NSCameraUseContinuityCameraDeviceType and re-signed.");
