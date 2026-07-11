import * as poseDetection from "@tensorflow-models/pose-detection";
import "@tensorflow/tfjs-backend-cpu";
import "@tensorflow/tfjs-backend-webgl";
import * as tf from "@tensorflow/tfjs-core";
import type { Landmark } from "./features";

export class PoseEngine {
  private detector: poseDetection.PoseDetector | null = null;
  async initialize() {
    try { await tf.setBackend("webgl"); } catch { await tf.setBackend("cpu"); }
    await tf.ready();
    this.detector = await poseDetection.createDetector(poseDetection.SupportedModels.MoveNet, {
      modelType: poseDetection.movenet.modelType.SINGLEPOSE_LIGHTNING,
      modelUrl: new URL("./models/movenet/model.json", window.location.href).href,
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
