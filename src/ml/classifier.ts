import type { CalibrationProfile, ClassCalibration, PostureClass, PosturePrediction } from "../types";

export const CALIBRATION_CLASSES = ["good", "slouch", "lean", "too_close"] as const;
function stats(samples: number[][]): ClassCalibration {
  const dimensions = samples[0]?.length ?? 0;
  const centroid = Array.from({ length: dimensions }, (_, i) => samples.reduce((sum, row) => sum + (row[i] ?? 0), 0) / samples.length);
  const scale = centroid.map((mean, i) => Math.max(0.05, Math.sqrt(samples.reduce((sum, row) => sum + ((row[i] ?? 0) - mean) ** 2, 0) / samples.length)));
  return { samples, centroid, scale };
}
export function createProfile(samples: Record<(typeof CALIBRATION_CLASSES)[number], number[][]>): CalibrationProfile {
  return { schemaVersion: 1, createdAt: new Date().toISOString(), modelVersion: "movenet-lightning-v4", featureVersion: "pose-features-v1", classes: {
    good: stats(samples.good), slouch: stats(samples.slouch), lean: stats(samples.lean), too_close: stats(samples.too_close),
  } };
}
function distance(features: number[], calibration: ClassCalibration) {
  const sampleDistances = calibration.samples.map(sample => Math.sqrt(sample.reduce((sum, value, i) => sum + ((features[i] ?? 0) - value) ** 2 / ((calibration.scale[i] ?? 1) ** 2), 0) / sample.length));
  return sampleDistances.sort((a, b) => a - b).slice(0, Math.min(5, sampleDistances.length)).reduce((a, b) => a + b, 0) / Math.min(5, sampleDistances.length);
}
export function classify(features: number[], profile: CalibrationProfile, capturedAt = Date.now()): PosturePrediction {
  const ranked = CALIBRATION_CLASSES.map(posture => ({ posture, distance: distance(features, profile.classes[posture]) })).sort((a, b) => a.distance - b.distance);
  const best = ranked[0]!; const second = ranked[1]!;
  const confidence = Math.max(0, Math.min(1, (second.distance - best.distance) / Math.max(second.distance, 0.001)));
  if (best.distance > 6 || confidence < 0.08) return { posture: "unknown", confidence, capturedAt, personVisible: true };
  return { posture: best.posture, confidence, capturedAt, personVisible: true };
}
