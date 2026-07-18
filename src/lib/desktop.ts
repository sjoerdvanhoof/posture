import type { CalibrationProfile, CameraPreference, DesktopAppState, DesktopCommand, HoudingDesktopAPI } from "../types";

const PROFILE_KEY = "houding-calibration";
const SETTINGS_KEY = "houding-settings";
const listeners = new Set<(command: DesktopCommand) => void>();
const browserFallback: HoudingDesktopAPI = {
  async getAppState(): Promise<DesktopAppState> { const p = await this.loadCalibration(); const s = JSON.parse(localStorage.getItem(SETTINGS_KEY) || "{}"); return { calibrated: Boolean(p), paused: Boolean(s.paused), launchAtLogin: false, monitoringState: p ? "starting" : "not_calibrated", appVersion: "0.1.3", automaticUpdateChecks: Boolean(s.automaticUpdateChecks), updateChecksConfigured: false }; },
  async setMonitoringPaused(paused) { localStorage.setItem(SETTINGS_KEY, JSON.stringify({ paused })); },
  async saveCalibration(profile) { localStorage.setItem(PROFILE_KEY, JSON.stringify(profile)); },
  async loadCalibration() { try { return JSON.parse(localStorage.getItem(PROFILE_KEY) || "null") as CalibrationProfile | null; } catch { return null; } },
  async clearCalibration() { localStorage.removeItem(PROFILE_KEY); },
  setPostureStatus() {},
  async showPostureNotification(payload) { if ("Notification" in window && Notification.permission === "granted") new Notification(payload.title, { body: payload.body }); },
  async getLaunchAtLogin() { return false; }, async setLaunchAtLogin() {},
  async openCameraPrivacySettings() {},
  async getCameraAccessStatus() { return "granted" as const; },
  async getCameraPreference() { try { return JSON.parse(localStorage.getItem("houding-camera") || "null") as CameraPreference | null; } catch { return null; } },
  async setCameraPreference(preference) { if (preference) localStorage.setItem("houding-camera", JSON.stringify(preference)); else localStorage.removeItem("houding-camera"); },
  async setAutomaticUpdateChecks(enabled) { const settings = JSON.parse(localStorage.getItem(SETTINGS_KEY) || "{}"); localStorage.setItem(SETTINGS_KEY, JSON.stringify({ ...settings, automaticUpdateChecks: enabled })); },
  async checkForUpdates() { return { status: "unavailable", currentVersion: "0.1.3", message: "Update checks are available in the desktop app after a download location is configured." }; },
  async openExternalLink(url) { window.open(url, "_blank", "noopener,noreferrer"); },
  onDesktopCommand(listener) { listeners.add(listener); return () => { listeners.delete(listener); }; },
};
export const desktop = window.houding ?? browserFallback;
