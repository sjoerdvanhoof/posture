export interface Landmark { name?: string; x: number; y: number; score?: number }
const ORDER = ["nose", "left_eye", "right_eye", "left_ear", "right_ear", "left_shoulder", "right_shoulder", "left_elbow", "right_elbow", "left_hip", "right_hip"];
function point(map: Map<string, Landmark>, name: string) { return map.get(name); }
function distance(a: Landmark, b: Landmark) { return Math.hypot(a.x - b.x, a.y - b.y); }
export function poseVisible(keypoints: Landmark[]) {
  const map = new Map(keypoints.map(k => [k.name ?? "", k]));
  return ["nose", "left_shoulder", "right_shoulder"].every(name => (map.get(name)?.score ?? 0) >= 0.35);
}
export function extractFeatures(keypoints: Landmark[]): number[] | null {
  if (!poseVisible(keypoints)) return null;
  const map = new Map(keypoints.map(k => [k.name ?? "", k]));
  const left = point(map, "left_shoulder")!; const right = point(map, "right_shoulder")!;
  const center = { x: (left.x + right.x) / 2, y: (left.y + right.y) / 2, score: 1 };
  const shoulderWidth = distance(left, right);
  if (shoulderWidth < 12) return null;
  const normalized: number[] = [];
  for (const name of ORDER) {
    const p = point(map, name);
    normalized.push(p && (p.score ?? 0) >= 0.25 ? (p.x - center.x) / shoulderWidth : 0, p && (p.score ?? 0) >= 0.25 ? (p.y - center.y) / shoulderWidth : 0, p?.score ?? 0);
  }
  const nose = point(map, "nose")!;
  const shoulderAngle = Math.atan2(right.y - left.y, right.x - left.x) / Math.PI;
  const headOffsetX = (nose.x - center.x) / shoulderWidth;
  const headHeight = (center.y - nose.y) / shoulderWidth;
  return [...normalized, shoulderAngle, headOffsetX, headHeight, shoulderWidth / 640];
}
