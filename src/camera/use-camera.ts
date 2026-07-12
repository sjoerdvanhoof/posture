import { useCallback, useEffect, useRef, useState } from "react";
import { desktop } from "../lib/desktop";
import { PoseEngine } from "../ml/pose-engine";
import type { Landmark } from "../ml/features";
import type { CameraDevice, CameraStatus } from "../types";
import { cameraErrorStatus, normalizeCameraDevices, resolvePreferredDevice } from "./devices";

// macOS withholds every frame (while reporting a live track) when the app has
// no camera privacy grant, so "opened but never delivered frames" usually
// means missing access, not a busy device. Reclassify so the UI can point at
// privacy settings instead of suggesting a reconnect.
async function resolveFailureStatus(error: unknown): Promise<CameraStatus> {
  const status = cameraErrorStatus(error);
  if (status !== "in-use" && status !== "error") return status;
  try {
    const access = await desktop.getCameraAccessStatus();
    if (access === "denied" || access === "restricted") return "denied";
  } catch { /* keep the original status */ }
  return status;
}

const constraints = (deviceId?: string): MediaStreamConstraints => ({
  video: deviceId ? { deviceId: { exact: deviceId }, width: { ideal: 640 }, height: { ideal: 480 }, frameRate: { ideal: 15, max: 30 } } : { width: { ideal: 640 }, height: { ideal: 480 }, frameRate: { ideal: 15, max: 30 } },
  audio: false,
});

async function playPreview(video: HTMLVideoElement, stream: MediaStream) {
  if (video.srcObject !== stream) video.srcObject = stream;
  // play() never settles when the OS opens the camera but delivers no frames
  // (e.g. a silently revoked macOS privacy grant), so it must run under the
  // same no-frame watchdog as the wait for the first frame.
  const playing = video.play();
  if (video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA && video.videoWidth > 0 && video.videoHeight > 0) { playing.catch(() => {}); return; }
  await new Promise<void>((resolve, reject) => {
    const timeout = window.setTimeout(() => { cleanup(); reject(new DOMException("Camera opened but delivered no video frames", "NotReadableError")); }, 5000);
    const loaded = () => { if (video.videoWidth > 0 && video.videoHeight > 0) { cleanup(); resolve(); } };
    const failed = () => { cleanup(); reject(new DOMException("Camera video element failed", "NotReadableError")); };
    const cleanup = () => { clearTimeout(timeout); video.removeEventListener("loadeddata", loaded); video.removeEventListener("error", failed); };
    video.addEventListener("loadeddata", loaded);
    video.addEventListener("error", failed);
    playing.then(loaded, error => {
      // React moves the shared ref between preview and hidden video elements when
      // navigating. Chromium may reject that element's pending play() with
      // AbortError even though the camera stream itself is healthy.
      if (error instanceof DOMException && error.name === "AbortError") return;
      console.warn("Camera preview could not autoplay", error);
      failed();
    });
  });
}

export function useCamera(active: boolean) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const activeRef = useRef(active);
  const selectedRef = useRef<string | null>(null);
  const devicesRef = useRef<CameraDevice[]>([]);
  const engine = useRef(new PoseEngine());
  const [devices, setDevices] = useState<CameraDevice[]>([]);
  const [selectedDeviceId, setSelectedDeviceId] = useState<string | null>(null);
  const [selectedDeviceLabel, setSelectedDeviceLabel] = useState<string | null>(null);
  const [status, setStatus] = useState<CameraStatus>("idle");
  const [landmarks, setLandmarks] = useState<Landmark[]>([]);
  const [inferenceError, setInferenceError] = useState(false);

  activeRef.current = active;
  selectedRef.current = selectedDeviceId;
  devicesRef.current = devices;

  const releaseStream = useCallback(() => {
    const stream = streamRef.current;
    streamRef.current = null;
    stream?.getTracks().forEach(track => track.stop());
    if (videoRef.current) videoRef.current.srcObject = null;
  }, []);

  const refreshDevices = useCallback(async () => {
    if (!navigator.mediaDevices?.enumerateDevices) { setDevices([]); return []; }
    const next = normalizeCameraDevices(await navigator.mediaDevices.enumerateDevices());
    setDevices(next);
    return next;
  }, []);

  const attachStream = useCallback(async (stream: MediaStream, device: CameraDevice | null) => {
    streamRef.current = stream;
    const track = stream.getVideoTracks()[0];
    const actualId = track?.getSettings().deviceId;
    const chosen = device || (actualId && devicesRef.current.find(item => item.deviceId === actualId)) || null;
    if (chosen) { setSelectedDeviceId(chosen.deviceId); setSelectedDeviceLabel(chosen.label); selectedRef.current = chosen.deviceId; }
    if (track) track.addEventListener("ended", () => {
      if (streamRef.current !== stream) return;
      streamRef.current = null;
      setLandmarks([]);
      setInferenceError(false);
      setStatus("disconnected");
      stream.getTracks().forEach(item => item.stop());
      if (videoRef.current) videoRef.current.srcObject = null;
    }, { once: true });
    if (videoRef.current) await playPreview(videoRef.current, stream);
    setStatus("ready");
  }, []);

  const selectDevice = useCallback(async (deviceId: string) => {
    const device = devices.find(item => item.deviceId === deviceId);
    if (!device) { setLandmarks([]); setStatus("not-found"); return; }
    setSelectedDeviceId(device.deviceId); setSelectedDeviceLabel(device.label); selectedRef.current = device.deviceId;
    setLandmarks([]); setInferenceError(false);
    if (!activeRef.current) { await desktop.setCameraPreference({ deviceId: device.deviceId, label: device.label }); return; }
    setStatus("starting"); releaseStream();
    try {
      const stream = await navigator.mediaDevices.getUserMedia(constraints(device.deviceId));
      await attachStream(stream, device);
      await desktop.setCameraPreference({ deviceId: device.deviceId, label: device.label });
    } catch (error) { releaseStream(); setStatus(await resolveFailureStatus(error)); }
  }, [attachStream, devices, releaseStream]);

  const start = useCallback(async () => {
    if (streamRef.current) {
      try { if (videoRef.current) await playPreview(videoRef.current, streamRef.current); setStatus("ready"); }
      catch (error) { releaseStream(); setLandmarks([]); setStatus(await resolveFailureStatus(error)); }
      return;
    }
    setLandmarks([]); setInferenceError(false); setStatus("requesting-permission");
    try {
      const permissionStream = await navigator.mediaDevices.getUserMedia(constraints());
      const available = await refreshDevices();
      const preference = await desktop.getCameraPreference();
      const preferred = resolvePreferredDevice(available, preference);
      if (preference && !preferred) {
        permissionStream.getTracks().forEach(track => track.stop());
        setSelectedDeviceId(preference.deviceId); setSelectedDeviceLabel(preference.label); selectedRef.current = preference.deviceId;
        setStatus("not-found");
        return;
      }
      const actualId = permissionStream.getVideoTracks()[0]?.getSettings().deviceId;
      if (preferred && actualId !== preferred.deviceId) {
        permissionStream.getTracks().forEach(track => track.stop());
        setStatus("starting");
        const stream = await navigator.mediaDevices.getUserMedia(constraints(preferred.deviceId));
        await attachStream(stream, preferred);
      } else await attachStream(permissionStream, preferred);
      if (preferred) await desktop.setCameraPreference({ deviceId: preferred.deviceId, label: preferred.label });
    } catch (error) { releaseStream(); setStatus(await resolveFailureStatus(error)); }
  }, [attachStream, refreshDevices, releaseStream]);

  const stop = useCallback(() => { releaseStream(); setLandmarks([]); setInferenceError(false); setStatus("idle"); }, [releaseStream]);

  useEffect(() => {
    const video = videoRef.current; const stream = streamRef.current;
    if (active && video && stream && video.srcObject !== stream) {
      setStatus("starting");
      void playPreview(video, stream).then(() => { if (videoRef.current === video && streamRef.current === stream) setStatus("ready"); }).catch(async error => {
        if (videoRef.current !== video || streamRef.current !== stream) return;
        releaseStream(); setLandmarks([]); setStatus(await resolveFailureStatus(error));
      });
    }
  });
  useEffect(() => { if (active) void start(); else stop(); return () => { if (!active) releaseStream(); }; }, [active, releaseStream, start, stop]);
  useEffect(() => {
    if (!navigator.mediaDevices?.addEventListener) return;
    const changed = () => { void refreshDevices().then(next => { if (streamRef.current && selectedRef.current && !next.some(device => device.deviceId === selectedRef.current)) streamRef.current.getVideoTracks()[0]?.dispatchEvent(new Event("ended")); }); };
    navigator.mediaDevices.addEventListener("devicechange", changed);
    return () => navigator.mediaDevices.removeEventListener("devicechange", changed);
  }, [refreshDevices]);
  useEffect(() => { if (!active || status !== "ready") return; let cancelled = false; let busy = false; const timer = window.setInterval(async () => { if (busy || !videoRef.current || videoRef.current.readyState < 2) return; busy = true; try { const points = await engine.current.estimate(videoRef.current); if (!cancelled) { setLandmarks(points); setInferenceError(false); } } catch (error) { console.error("Local pose model failed to initialize", error); if (!cancelled) setInferenceError(true); } finally { busy = false; } }, 200); return () => { cancelled = true; clearInterval(timer); }; }, [active, status]);
  useEffect(() => () => { releaseStream(); engine.current.dispose(); }, [releaseStream]);

  return { videoRef, devices, selectedDeviceId, selectedDeviceLabel, status, landmarks, inferenceError, refreshDevices, selectDevice, start, stop };
}
