import type { CameraDevice, CameraPreference, CameraStatus } from "../types";

export function cameraErrorStatus(error: unknown): CameraStatus {
  if (!(error instanceof DOMException)) return "error";
  if (error.name === "NotAllowedError" || error.name === "PermissionDeniedError") return "denied";
  if (error.name === "NotFoundError" || error.name === "OverconstrainedError") return "not-found";
  if (error.name === "NotReadableError" || error.name === "TrackStartError") return "in-use";
  return "error";
}

export function normalizeCameraDevices(inputs: MediaDeviceInfo[]): CameraDevice[] {
  let cameraNumber = 0;
  return inputs.filter(device => device.kind === "videoinput").map(device => {
    cameraNumber += 1;
    return { deviceId: device.deviceId, label: device.label.trim() || `Camera ${cameraNumber}`, isDefault: device.deviceId === "default" };
  });
}

export function resolvePreferredDevice(devices: CameraDevice[], preference: CameraPreference | null): CameraDevice | null {
  if (!preference) return devices.find(device => device.isDefault) ?? devices[0] ?? null;
  const exact = devices.find(device => device.deviceId === preference.deviceId);
  if (exact) return exact;
  const labelMatches = devices.filter(device => device.label === preference.label);
  return labelMatches.length === 1 ? labelMatches[0]! : null;
}
