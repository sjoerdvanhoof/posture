import { app, BrowserWindow, ipcMain, Menu, nativeImage, Notification, session, shell, systemPreferences, Tray } from "electron";
import { mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import type { CalibrationProfile, DesktopCommand, MonitoringState, PostureClass, PostureNotification, PostureStatusUpdate } from "../src/types";

let window: BrowserWindow | null = null;
let tray: Tray | null = null;
let quitting = false;
let paused = false;
let monitoringState: MonitoringState = "not_calibrated";
let currentPosture: PostureClass = "unknown";
const profilePath = () => path.join(app.getPath("userData"), "calibration-v1.json");

const stateColors: Record<MonitoringState, string> = {
  good: "#31A86A", poor: "#E6534D", starting: "#E6A23C", camera_error: "#E6A23C",
  paused: "#8C959F", unknown: "#8C959F", not_calibrated: "#8C959F",
};
function trayImage(state: MonitoringState) {
  const color = stateColors[state];
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32"><circle cx="16" cy="16" r="10" fill="${color}"/><circle cx="16" cy="16" r="10" fill="none" stroke="white" stroke-opacity=".9" stroke-width="2"/></svg>`;
  const image = nativeImage.createFromDataURL(`data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`);
  image.setTemplateImage(false);
  return image.resize({ width: 18, height: 18 });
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
function sendCommand(command: DesktopCommand) { showWindow(); window?.webContents.send("desktop:command", command); }
function showWindow() { window?.show(); window?.focus(); if (process.platform === "darwin") app.dock?.show(); }
function updateTray() {
  if (!tray) return;
  tray.setImage(trayImage(monitoringState));
  const postureLabel = currentPosture === "too_close" ? "Too close" : currentPosture[0]?.toUpperCase() + currentPosture.slice(1);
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
  if (devUrl) void window.loadURL(devUrl); else void window.loadFile(path.join(appRoot, "dist/index.html"));
  window.once("ready-to-show", () => window?.show());
  window.on("close", event => { if (!quitting) { event.preventDefault(); window?.hide(); if (process.platform === "darwin") app.dock?.hide(); } });
  window.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
}

app.whenReady().then(async () => {
  session.defaultSession.setPermissionCheckHandler((_wc, permission, origin, details) => permission === "media" && details.mediaType === "video" && (origin.startsWith("file:") || origin.startsWith("http://localhost")));
  session.defaultSession.setPermissionRequestHandler((wc, permission, callback, details) => {
    const mediaTypes = "mediaTypes" in details ? details.mediaTypes : [];
    callback(permission === "media" && mediaTypes?.includes("video") === true && (wc.getURL().startsWith("file:") || wc.getURL().startsWith("http://localhost")));
  });
  session.defaultSession.webRequest.onBeforeRequest((details, callback) => {
    const allowed = details.url.startsWith("file:") || details.url.startsWith("blob:") || details.url.startsWith("data:") || (process.env.HOUDING_DEV_URL && (details.url.startsWith("http://localhost") || details.url.startsWith("ws://localhost")));
    callback({ cancel: !allowed });
  });
  createWindow();
  tray = new Tray(trayImage("not_calibrated")); tray.on("click", () => sendCommand("open"));
  monitoringState = (await loadProfile()) ? "starting" : "not_calibrated"; updateTray();
});
app.on("activate", showWindow);
app.on("before-quit", () => { quitting = true; });
app.on("window-all-closed", () => { if (process.platform !== "darwin" && quitting) app.quit(); });

ipcMain.handle("app:get-state", async () => ({ calibrated: Boolean(await loadProfile()), paused, launchAtLogin: app.getLoginItemSettings().openAtLogin, monitoringState }));
ipcMain.handle("monitoring:set-paused", (_e, value) => { if (typeof value !== "boolean") throw new Error("Invalid pause state"); paused = value; monitoringState = value ? "paused" : "starting"; updateTray(); });
ipcMain.handle("calibration:load", loadProfile);
ipcMain.handle("calibration:save", async (_e, profile) => { await saveProfile(profile); monitoringState = "starting"; updateTray(); });
ipcMain.handle("calibration:clear", async () => { await rm(profilePath(), { force: true }); monitoringState = "not_calibrated"; updateTray(); });
ipcMain.on("posture:status", (_e, status: PostureStatusUpdate) => { if (!status || !isState(status.state) || !isPosture(status.posture) || typeof status.confidence !== "number") return; monitoringState = status.state; currentPosture = status.posture; updateTray(); });
ipcMain.handle("notification:show", (_e, payload: PostureNotification) => { if (!payload || !["slouch", "lean", "too_close"].includes(payload.posture)) throw new Error("Invalid notification"); const n = new Notification({ title: payload.title, body: payload.body, silent: true }); n.on("click", showWindow); n.show(); });
ipcMain.handle("login:get", () => app.getLoginItemSettings().openAtLogin);
ipcMain.handle("login:set", (_e, enabled) => { if (typeof enabled !== "boolean") throw new Error("Invalid login setting"); app.setLoginItemSettings({ openAtLogin: enabled }); });
ipcMain.handle("privacy:camera-settings", async () => { if (process.platform === "darwin") { if (systemPreferences.getMediaAccessStatus("camera") === "not-determined") await systemPreferences.askForMediaAccess("camera"); else await shell.openExternal("x-apple.systempreferences:com.apple.preference.security?Privacy_Camera"); } else await shell.openExternal("ms-settings:privacy-webcam"); });
