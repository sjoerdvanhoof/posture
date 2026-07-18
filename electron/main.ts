import { app, BrowserWindow, ipcMain, Menu, nativeImage, Notification, protocol, session, shell, systemPreferences, Tray } from "electron";
import { mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import type { CalibrationProfile, CameraPreference, DesktopCommand, MonitoringState, PostureClass, PostureNotification, PostureStatusUpdate } from "../src/types";
import type { UpdateCheckResult } from "../src/types";
import { compareVersions, parseUpdateManifest } from "../src/release/updates";
import { userDataPath } from "../src/desktop/storage-paths";

// Electron otherwise derives this directory from the package name, causing local
// development runs to seed calibration data that packaged builds later reuse.
app.setPath("userData", userDataPath(app.getPath("appData"), app.isPackaged));

let window: BrowserWindow | null = null;
let tray: Tray | null = null;
let quitting = false;
let paused = false;
let monitoringState: MonitoringState = "not_calibrated";
let currentPosture: PostureClass = "unknown";
let lastTrayRender = "";
const trayImageCache = new Map<string, Electron.NativeImage>();
const profilePath = () => path.join(app.getPath("userData"), "calibration-v1.json");
const preferencesPath = () => path.join(app.getPath("userData"), "preferences-v1.json");
interface StoredPreferences { schemaVersion: 1; preferredCamera: CameraPreference | null; automaticUpdateChecks: boolean }
interface ReleaseConfiguration { websiteUrl: string | null; updateManifestUrl: string | null }
const trustedExternalUrls = new Set(["https://support.apple.com"]);
protocol.registerSchemesAsPrivileged([{ scheme: "houding", privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true } }]);

const stateIcons: Record<MonitoringState, string> = {
  good: "tray-good.png", poor: "tray-poor.png", starting: "tray-starting.png", camera_error: "tray-starting.png",
  paused: "tray-neutral.png", unknown: "tray-neutral.png", not_calibrated: "tray-neutral.png",
};
function trayImage(state: MonitoringState) {
  const postureIcon = state === "poor" ? ({ slouch: "tray-slouch.png", lean: "tray-lean.png", too_close: "tray-too-close.png" } as const)[currentPosture as "slouch" | "lean" | "too_close"] : undefined;
  const icon = postureIcon ?? stateIcons[state];
  const cacheKey = `${state}:${icon}`;
  const cached = trayImageCache.get(cacheKey);
  if (cached) return cached;
  const image = nativeImage.createFromPath(path.join(app.getAppPath(), "assets", icon));
  image.setTemplateImage(false);
  const resized = image.resize({ width: 20, height: 20, quality: "best" });
  trayImageCache.set(cacheKey, resized);
  return resized;
}
function isPosture(value: unknown): value is PostureClass { return ["good", "slouch", "lean", "too_close", "unknown"].includes(String(value)); }
function isState(value: unknown): value is MonitoringState { return ["not_calibrated", "starting", "good", "poor", "unknown", "paused", "camera_error"].includes(String(value)); }
function isProfile(value: unknown): value is CalibrationProfile {
  if (!value || typeof value !== "object") return false;
  const p = value as Partial<CalibrationProfile>;
  if (p.schemaVersion !== 1 || p.modelVersion !== "movenet-lightning-v4" || p.featureVersion !== "pose-features-v1" || !p.classes) return false;
  return ["good", "slouch", "lean", "too_close"].every(key => {
    const c = p.classes?.[key as keyof typeof p.classes];
    return c && Array.isArray(c.samples) && c.samples.length >= 3 && Array.isArray(c.centroid) && Array.isArray(c.scale);
  });
}
async function loadProfile() { try { const parsed = JSON.parse(await readFile(profilePath(), "utf8")); return isProfile(parsed) ? parsed : null; } catch { return null; } }
async function saveProfile(profile: CalibrationProfile) {
  if (!isProfile(profile)) throw new Error("Invalid calibration profile");
  await mkdir(app.getPath("userData"), { recursive: true });
  const temp = `${profilePath()}.tmp`;
  await writeFile(temp, JSON.stringify(profile), { mode: 0o600 });
  await rename(temp, profilePath());
}
function isCameraPreference(value: unknown): value is CameraPreference {
  if (!value || typeof value !== "object") return false;
  const p = value as Partial<CameraPreference>;
  return typeof p.deviceId === "string" && p.deviceId.length > 0 && p.deviceId.length <= 1024 && typeof p.label === "string" && p.label.length <= 512;
}
async function loadPreferences(): Promise<StoredPreferences> {
  try {
    const value = JSON.parse(await readFile(preferencesPath(), "utf8"));
    return { schemaVersion: 1, preferredCamera: value?.preferredCamera === null || isCameraPreference(value?.preferredCamera) ? value.preferredCamera : null, automaticUpdateChecks: value?.automaticUpdateChecks === true };
  } catch { return { schemaVersion: 1, preferredCamera: null, automaticUpdateChecks: false }; }
}
async function savePreferences(value: StoredPreferences) { await mkdir(app.getPath("userData"), { recursive: true }); const temp = `${preferencesPath()}.tmp`; await writeFile(temp, JSON.stringify(value), { mode: 0o600 }); await rename(temp, preferencesPath()); }
async function loadCameraPreference() { return (await loadPreferences()).preferredCamera; }
async function saveCameraPreference(preferredCamera: CameraPreference | null) {
  if (preferredCamera !== null && !isCameraPreference(preferredCamera)) throw new Error("Invalid camera preference");
  await savePreferences({ ...(await loadPreferences()), preferredCamera });
}
function validHttpsUrl(value: unknown) { if (typeof value !== "string" || !value) return null; try { const url = new URL(value); return url.protocol === "https:" ? url.href : null; } catch { return null; } }
async function loadReleaseConfiguration(): Promise<ReleaseConfiguration> {
  try { const metadata = JSON.parse(await readFile(path.join(app.getAppPath(), "package.json"), "utf8")); return { websiteUrl: validHttpsUrl(metadata?.houding?.websiteUrl), updateManifestUrl: validHttpsUrl(metadata?.houding?.updateManifestUrl) }; }
  catch { return { websiteUrl: null, updateManifestUrl: null }; }
}
async function checkForUpdates(notifyWhenAvailable = false): Promise<UpdateCheckResult> {
  const currentVersion = app.getVersion(); const configuration = await loadReleaseConfiguration();
  if (!configuration.updateManifestUrl) return { status: "unavailable", currentVersion, message: "The update download location has not been configured yet." };
  try {
    const response = await fetch(configuration.updateManifestUrl, { headers: { accept: "application/json", "user-agent": `Houding/${currentVersion}` }, signal: AbortSignal.timeout(8000) });
    if (!response.ok) throw new Error(`Update server returned ${response.status}`);
    const manifest = parseUpdateManifest(await response.json());
    const asset = manifest.platforms[`${process.platform}-${process.arch}` as keyof typeof manifest.platforms];
    if (!asset) return { status: "unavailable", currentVersion, latestVersion: manifest.version, notesUrl: manifest.notesUrl, message: "No download is available for this computer yet." };
    trustedExternalUrls.add(new URL(asset.url).origin); trustedExternalUrls.add(new URL(manifest.notesUrl).origin);
    if (compareVersions(manifest.version, currentVersion) <= 0) return { status: "current", currentVersion, latestVersion: manifest.version, notesUrl: manifest.notesUrl };
    const result: UpdateCheckResult = { status: "available", currentVersion, latestVersion: manifest.version, downloadUrl: asset.url, notesUrl: manifest.notesUrl };
    if (notifyWhenAvailable && Notification.isSupported()) { const notification = new Notification({ title: `Houding ${manifest.version} is available`, body: "Open the download page when you are ready to update.", silent: true }); notification.on("click", () => void shell.openExternal(configuration.websiteUrl ?? manifest.notesUrl)); notification.show(); }
    return result;
  } catch (error) { return { status: "error", currentVersion, message: error instanceof Error ? error.message : "The update check failed." }; }
}
function sendCommand(command: DesktopCommand) { showWindow(); window?.webContents.send("desktop:command", command); }
function showWindow() { window?.show(); window?.focus(); if (process.platform === "darwin") app.dock?.show(); }
function updateTray() {
  if (!tray) return;
  const postureLabel = currentPosture === "too_close" ? "Too close" : currentPosture[0]?.toUpperCase() + currentPosture.slice(1);
  const renderKey = `${monitoringState}:${currentPosture}:${paused}`;
  if (renderKey === lastTrayRender) return;
  lastTrayRender = renderKey;
  tray.setImage(trayImage(monitoringState));
  tray.setToolTip(`Houding · ${monitoringState === "poor" ? postureLabel : monitoringState.replace("_", " ")}`);
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: `Status: ${monitoringState === "poor" ? postureLabel : monitoringState.replace("_", " ")}`, enabled: false },
    { type: "separator" },
    { label: "Open Houding", click: () => sendCommand("open") },
    { label: paused ? "Resume monitoring" : "Pause monitoring", click: () => sendCommand(paused ? "resume" : "pause") },
    { label: "Recalibrate…", click: () => sendCommand("recalibrate") },
    { type: "separator" },
    { label: "Start at login", type: "checkbox", checked: app.getLoginItemSettings().openAtLogin, click: item => app.setLoginItemSettings({ openAtLogin: item.checked }) },
    { label: "Quit Houding", click: () => { quitting = true; app.quit(); } },
  ]));
}
function createWindow() {
  const appRoot = app.getAppPath();
  window = new BrowserWindow({ width: 1040, height: 720, minWidth: 860, minHeight: 620, titleBarStyle: "hiddenInset", backgroundColor: "#F4F7F2", show: false,
    webPreferences: { preload: path.join(appRoot, "dist-electron/preload.cjs"), contextIsolation: true, nodeIntegration: false, sandbox: true } });
  const devUrl = process.env.HOUDING_DEV_URL;
  if (devUrl) void window.loadURL(devUrl); else void window.loadURL("houding://app/index.html");
  if (process.env.HOUDING_CAMERA_DIAGNOSTICS === "1") window.webContents.once("did-finish-load", async () => {
    try {
      const result = await window?.webContents.executeJavaScript(`(async () => {
        const stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
        const devices = (await navigator.mediaDevices.enumerateDevices()).filter(device => device.kind === "videoinput").map(device => ({ deviceId: device.deviceId, label: device.label }));
        const track = stream.getVideoTracks()[0];
        const activeTrack = track ? { label: track.label, readyState: track.readyState, settings: track.getSettings() } : null;
        const video = document.createElement("video"); video.muted = true; video.srcObject = stream; document.body.appendChild(video); await video.play();
        await new Promise((resolve, reject) => { if (video.readyState >= 2) return resolve(); const timeout = setTimeout(() => reject(new Error("No video frame within 5 seconds")), 5000); video.addEventListener("loadeddata", () => { clearTimeout(timeout); resolve(); }, { once: true }); });
        const firstTime = video.currentTime; await new Promise(resolve => setTimeout(resolve, 750));
        const frame = { width: video.videoWidth, height: video.videoHeight, firstTime, currentTime: video.currentTime, advanced: video.currentTime > firstTime };
        video.remove();
        stream.getTracks().forEach(item => item.stop());
        return { devices, activeTrack, frame };
      })()`);
      console.log(`HOUDING_CAMERA_DIAGNOSTICS=${JSON.stringify(result)}`);
    } catch (error) { console.error("HOUDING_CAMERA_DIAGNOSTICS_FAILED", error); }
  });
  window.once("ready-to-show", () => window?.show());
  window.on("close", event => { if (!quitting) { event.preventDefault(); window?.hide(); if (process.platform === "darwin") app.dock?.hide(); } });
  window.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
}

app.whenReady().then(async () => {
  protocol.handle("houding", async request => {
    const url = new URL(request.url);
    const relative = decodeURIComponent(url.pathname).replace(/^\/+/, "") || "index.html";
    const normalized = path.normalize(relative);
    if (normalized.startsWith("..") || path.isAbsolute(normalized)) return new Response("Not found", { status: 404 });
    const file = path.join(app.getAppPath(), "dist", normalized);
    try {
      const body = await readFile(file);
      const extension = path.extname(file).toLowerCase();
      const contentType: Record<string, string> = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".bin": "application/octet-stream", ".wasm": "application/wasm", ".png": "image/png", ".svg": "image/svg+xml" };
      return new Response(body, { headers: { "content-type": contentType[extension] ?? "application/octet-stream" } });
    } catch { return new Response("Not found", { status: 404 }); }
  });
  session.defaultSession.setPermissionCheckHandler((_wc, permission, origin, details) => permission === "media" && details.mediaType === "video" && (origin.startsWith("houding:") || origin.startsWith("http://localhost")));
  session.defaultSession.setPermissionRequestHandler((wc, permission, callback, details) => {
    const mediaTypes = "mediaTypes" in details ? details.mediaTypes : [];
    callback(permission === "media" && mediaTypes?.includes("video") === true && (wc.getURL().startsWith("houding:") || wc.getURL().startsWith("http://localhost")));
  });
  session.defaultSession.webRequest.onBeforeRequest((details, callback) => {
    const allowed = details.url.startsWith("houding:") || details.url.startsWith("blob:") || details.url.startsWith("data:") || (process.env.HOUDING_DEV_URL && (details.url.startsWith("http://localhost") || details.url.startsWith("ws://localhost")));
    callback({ cancel: !allowed });
  });
  // Finish the native TCC request before the renderer can call getUserMedia.
  // Starting both requests concurrently can make Chromium report a denial
  // before macOS has registered the app, leaving the Camera settings list empty.
  if (process.platform === "darwin" && systemPreferences.getMediaAccessStatus("camera") === "not-determined") await systemPreferences.askForMediaAccess("camera");
  createWindow();
  tray = new Tray(trayImage("not_calibrated"));
  monitoringState = (await loadProfile()) ? "starting" : "not_calibrated"; updateTray();
});
app.on("activate", showWindow);
app.on("before-quit", () => { quitting = true; });
app.on("window-all-closed", () => { if (process.platform !== "darwin" && quitting) app.quit(); });

ipcMain.handle("app:get-state", async () => { const preferences = await loadPreferences(); const release = await loadReleaseConfiguration(); if (release.websiteUrl) trustedExternalUrls.add(new URL(release.websiteUrl).origin); return { calibrated: Boolean(await loadProfile()), paused, launchAtLogin: app.getLoginItemSettings().openAtLogin, monitoringState, appVersion: app.getVersion(), automaticUpdateChecks: preferences.automaticUpdateChecks, updateChecksConfigured: Boolean(release.updateManifestUrl) }; });
ipcMain.handle("monitoring:set-paused", (_e, value) => { if (typeof value !== "boolean") throw new Error("Invalid pause state"); paused = value; monitoringState = value ? "paused" : "starting"; updateTray(); });
ipcMain.handle("calibration:load", loadProfile);
ipcMain.handle("calibration:save", async (_e, profile) => { await saveProfile(profile); monitoringState = "starting"; updateTray(); });
ipcMain.handle("calibration:clear", async () => { await rm(profilePath(), { force: true }); monitoringState = "not_calibrated"; updateTray(); });
ipcMain.on("posture:status", (_e, status: PostureStatusUpdate) => { if (!status || !isState(status.state) || !isPosture(status.posture) || typeof status.confidence !== "number") return; monitoringState = status.state; currentPosture = status.posture; updateTray(); });
ipcMain.handle("notification:show", (_e, payload: PostureNotification) => { if (!payload || !["slouch", "lean", "too_close"].includes(payload.posture)) throw new Error("Invalid notification"); const n = new Notification({ title: payload.title, body: payload.body, silent: true }); n.on("click", showWindow); n.show(); });
ipcMain.handle("login:get", () => app.getLoginItemSettings().openAtLogin);
ipcMain.handle("login:set", (_e, enabled) => { if (typeof enabled !== "boolean") throw new Error("Invalid login setting"); app.setLoginItemSettings({ openAtLogin: enabled }); });
ipcMain.handle("privacy:camera-settings", async () => { if (process.platform === "darwin") { if (systemPreferences.getMediaAccessStatus("camera") === "not-determined") await systemPreferences.askForMediaAccess("camera"); else await shell.openExternal("x-apple.systempreferences:com.apple.preference.security?Privacy_Camera"); } else await shell.openExternal("ms-settings:privacy-webcam"); });
ipcMain.handle("privacy:camera-status", () => process.platform === "darwin" ? systemPreferences.getMediaAccessStatus("camera") : "granted");
ipcMain.handle("camera-preference:get", loadCameraPreference);
ipcMain.handle("camera-preference:set", (_e, preference) => saveCameraPreference(preference));
ipcMain.handle("updates:set-automatic", async (_e, enabled) => { if (typeof enabled !== "boolean") throw new Error("Invalid update preference"); await savePreferences({ ...(await loadPreferences()), automaticUpdateChecks: enabled }); });
ipcMain.handle("updates:check", (_e, notifyWhenAvailable) => { if (typeof notifyWhenAvailable !== "boolean") throw new Error("Invalid update request"); return checkForUpdates(notifyWhenAvailable); });
ipcMain.handle("external:open", async (_e, value) => { const url = new URL(String(value)); if (url.protocol !== "https:" || !trustedExternalUrls.has(url.origin)) throw new Error("External URL is not allowed"); await shell.openExternal(url.href); });
