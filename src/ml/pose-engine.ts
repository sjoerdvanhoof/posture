import type { Landmark } from "./features";

interface PoseResult { keypoints: Array<{ name?: string; x: number; y: number; score?: number }> }
interface PoseDetector { estimatePoses(video: HTMLVideoElement, config: { flipHorizontal: boolean }): Promise<PoseResult[]>; dispose(): void }
interface TensorFlowGlobal { setBackend(name: string): Promise<boolean>; ready(): Promise<void> }
interface PoseDetectionGlobal {
  SupportedModels: { MoveNet: unknown };
  movenet: { modelType: { SINGLEPOSE_LIGHTNING: string } };
  createDetector(model: unknown, config: { modelType: string; modelUrl: string; enableSmoothing: boolean }): Promise<PoseDetector>;
}

function loadScript(src: string) {
  return new Promise<void>((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>(`script[data-houding-runtime="${src}"]`);
    if (existing?.dataset.loaded === "true") { resolve(); return; }
    const script = existing ?? document.createElement("script");
    script.dataset.houdingRuntime = src;
    script.addEventListener("load", () => { script.dataset.loaded = "true"; resolve(); }, { once: true });
    script.addEventListener("error", () => reject(new Error(`Could not load ${src}`)), { once: true });
    if (!existing) { script.src = src; document.head.appendChild(script); }
  });
}

export class PoseEngine {
  private detector: PoseDetector | null = null;
  async initialize() {
    await loadScript("/vendor/tf.min.js");
    await loadScript("/vendor/pose-detection.min.js");
    const tf = (window as unknown as { tf?: TensorFlowGlobal }).tf;
    const poseDetection = (window as unknown as { poseDetection?: PoseDetectionGlobal }).poseDetection;
    if (!tf || !poseDetection) throw new Error("Bundled posture runtime did not load");
    const webglReady = await tf.setBackend("webgl").catch(() => false);
    if (!webglReady) await tf.setBackend("cpu");
    await tf.ready();
    this.detector = await poseDetection.createDetector(poseDetection.SupportedModels.MoveNet, {
      modelType: poseDetection.movenet.modelType.SINGLEPOSE_LIGHTNING,
      modelUrl: new URL("/models/movenet/model.json", window.location.origin).href,
      enableSmoothing: true,
    });
  }
  async estimate(video: HTMLVideoElement): Promise<Landmark[]> {
    if (!this.detector) await this.initialize();
    const poses = await this.detector!.estimatePoses(video, { flipHorizontal: false });
    return (poses[0]?.keypoints ?? []).map(point => ({ name: point.name, x: point.x, y: point.y, score: point.score }));
  }
  dispose() { this.detector?.dispose(); this.detector = null; }
}
