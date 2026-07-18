export type PostureClass = "good" | "slouch" | "lean" | "too_close" | "unknown";
export type MonitoringState = "not_calibrated" | "starting" | "good" | "poor" | "unknown" | "paused" | "camera_error";

export interface PosturePrediction { posture: PostureClass; confidence: number; capturedAt: number; personVisible: boolean }
export interface ClassCalibration { samples: number[][]; centroid: number[]; scale: number[] }
export interface CalibrationProfile {
  schemaVersion: 1;
  createdAt: string;
  modelVersion: "movenet-lightning-v4";
  featureVersion: "pose-features-v1";
  classes: Record<Exclude<PostureClass, "unknown">, ClassCalibration>;
}
export interface DesktopAppState { calibrated: boolean; paused: boolean; launchAtLogin: boolean; monitoringState: MonitoringState; appVersion: string; automaticUpdateChecks: boolean; updateChecksConfigured: boolean }
export interface PostureStatusUpdate { state: MonitoringState; posture: PostureClass; confidence: number }
export type DesktopCommand = "open" | "pause" | "resume" | "recalibrate";
export interface PostureNotification { posture: Exclude<PostureClass, "good" | "unknown">; title: string; body: string }
export interface CameraPreference { deviceId: string; label: string }
export interface CameraDevice { deviceId: string; label: string; isDefault: boolean }
export type CameraStatus = "idle" | "requesting-permission" | "starting" | "ready" | "disconnected" | "denied" | "not-found" | "in-use" | "error";
export interface UpdateCheckResult { status: "unavailable" | "current" | "available" | "error"; currentVersion: string; latestVersion?: string; downloadUrl?: string; notesUrl?: string; message?: string }

export interface HoudingDesktopAPI {
  getAppState(): Promise<DesktopAppState>;
  setMonitoringPaused(paused: boolean): Promise<void>;
  saveCalibration(calibration: CalibrationProfile): Promise<void>;
  loadCalibration(): Promise<CalibrationProfile | null>;
  clearCalibration(): Promise<void>;
  setPostureStatus(status: PostureStatusUpdate): void;
  showPostureNotification(payload: PostureNotification): Promise<void>;
  getLaunchAtLogin(): Promise<boolean>;
  setLaunchAtLogin(enabled: boolean): Promise<void>;
  openCameraPrivacySettings(): Promise<void>;
  getCameraAccessStatus(): Promise<"not-determined" | "granted" | "denied" | "restricted" | "unknown">;
  getCameraPreference(): Promise<CameraPreference | null>;
  setCameraPreference(preference: CameraPreference | null): Promise<void>;
  setAutomaticUpdateChecks(enabled: boolean): Promise<void>;
  checkForUpdates(notifyWhenAvailable?: boolean): Promise<UpdateCheckResult>;
  openExternalLink(url: string): Promise<void>;
  onDesktopCommand(listener: (command: DesktopCommand) => void): () => void;
}

declare global { interface Window { houding?: HoudingDesktopAPI } }
