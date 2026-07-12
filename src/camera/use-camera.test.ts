import { describe, expect, test } from "bun:test";
import { cameraErrorStatus, normalizeCameraDevices, resolvePreferredDevice } from "./devices";
import type { CameraDevice } from "../types";

function mediaDevice(kind: MediaDeviceKind, deviceId: string, label = ""): MediaDeviceInfo {
  return { kind, deviceId, label, groupId: "group", toJSON: () => ({}) };
}

describe("camera device selection", () => {
  test("filters video inputs and supplies neutral labels", () => {
    expect(normalizeCameraDevices([
      mediaDevice("audioinput", "mic", "Microphone"),
      mediaDevice("videoinput", "default", ""),
      mediaDevice("videoinput", "iphone", "Sjoerd’s iPhone"),
    ])).toEqual([
      { deviceId: "default", label: "Camera 1", isDefault: true },
      { deviceId: "iphone", label: "Sjoerd’s iPhone", isDefault: false },
    ]);
  });

  test("prefers an exact saved device", () => {
    const devices: CameraDevice[] = [{ deviceId: "new-id", label: "Phone", isDefault: false }, { deviceId: "saved-id", label: "Phone", isDefault: false }];
    expect(resolvePreferredDevice(devices, { deviceId: "saved-id", label: "Phone" })?.deviceId).toBe("saved-id");
  });

  test("falls back by label only for a unique match", () => {
    const one: CameraDevice[] = [{ deviceId: "new-id", label: "Phone", isDefault: false }];
    expect(resolvePreferredDevice(one, { deviceId: "old-id", label: "Phone" })?.deviceId).toBe("new-id");
    expect(resolvePreferredDevice([...one, { deviceId: "other", label: "Phone", isDefault: false }], { deviceId: "old-id", label: "Phone" })).toBeNull();
  });

  test("uses the default input only when there is no saved preference", () => {
    const devices: CameraDevice[] = [{ deviceId: "usb", label: "USB", isDefault: false }, { deviceId: "default", label: "Default", isDefault: true }];
    expect(resolvePreferredDevice(devices, null)?.deviceId).toBe("default");
    expect(resolvePreferredDevice(devices, { deviceId: "missing", label: "Missing" })).toBeNull();
  });
});

describe("camera errors", () => {
  test("normalizes browser media errors", () => {
    expect(cameraErrorStatus(new DOMException("", "NotAllowedError"))).toBe("denied");
    expect(cameraErrorStatus(new DOMException("", "NotFoundError"))).toBe("not-found");
    expect(cameraErrorStatus(new DOMException("", "OverconstrainedError"))).toBe("not-found");
    expect(cameraErrorStatus(new DOMException("", "NotReadableError"))).toBe("in-use");
    expect(cameraErrorStatus(new Error("unknown"))).toBe("error");
  });
});
