import { contextBridge, ipcRenderer } from "electron";
import type { CalibrationProfile, CameraPreference, DesktopCommand, HoudingDesktopAPI, PostureNotification, PostureStatusUpdate } from "../src/types";

const api: HoudingDesktopAPI = {
  getAppState: () => ipcRenderer.invoke("app:get-state"),
  setMonitoringPaused: (paused: boolean) => ipcRenderer.invoke("monitoring:set-paused", paused),
  saveCalibration: (profile: CalibrationProfile) => ipcRenderer.invoke("calibration:save", profile),
  loadCalibration: () => ipcRenderer.invoke("calibration:load"),
  clearCalibration: () => ipcRenderer.invoke("calibration:clear"),
  setPostureStatus: (status: PostureStatusUpdate) => ipcRenderer.send("posture:status", status),
  showPostureNotification: (payload: PostureNotification) => ipcRenderer.invoke("notification:show", payload),
  getLaunchAtLogin: () => ipcRenderer.invoke("login:get"),
  setLaunchAtLogin: (enabled: boolean) => ipcRenderer.invoke("login:set", enabled),
  openCameraPrivacySettings: () => ipcRenderer.invoke("privacy:camera-settings"),
  getCameraAccessStatus: () => ipcRenderer.invoke("privacy:camera-status"),
  getCameraPreference: () => ipcRenderer.invoke("camera-preference:get"),
  setCameraPreference: (preference: CameraPreference | null) => ipcRenderer.invoke("camera-preference:set", preference),
  setAutomaticUpdateChecks: (enabled: boolean) => ipcRenderer.invoke("updates:set-automatic", enabled),
  checkForUpdates: (notifyWhenAvailable = false) => ipcRenderer.invoke("updates:check", notifyWhenAvailable),
  openExternalLink: (url: string) => ipcRenderer.invoke("external:open", url),
  onDesktopCommand: (listener: (command: DesktopCommand) => void) => {
    const handler = (_event: Electron.IpcRendererEvent, command: DesktopCommand) => listener(command);
    ipcRenderer.on("desktop:command", handler);
    return () => ipcRenderer.removeListener("desktop:command", handler);
  },
};
contextBridge.exposeInMainWorld("houding", api);
