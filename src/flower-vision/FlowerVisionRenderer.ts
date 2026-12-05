import { ALPHA_GAMMA, ALPHA_MAX, ALPHA_MIN, BACKGROUND_COLOR, CAMERA_DISTANCE, DEPTH_BUCKETS, LINE_COLOR_BACK, LINE_COLOR_FRONT, LINE_WIDTH_MAX_CSS_PX, LINE_WIDTH_MIN_CSS_PX, RIM_ALPHA, RIM_COLOR, RIM_WIDTH_CSS_PX, SPHERE_RADIUS_RATIO } from "./FlowerVisionConstants";
import type { FlowerVisionGeometry, Vector3 } from "./FlowerVisionGeometry";
import type { FlowerVisionPose } from "./FlowerVisionMotion";

export interface ProjectedPoint { x: number; y: number; z: number; factor: number; }
export function rotatePoint([x, y, z]: Vector3, pose: Omit<FlowerVisionPose, "scale">): Vector3 {
  const x1 = x * Math.cos(pose.yaw) + z * Math.sin(pose.yaw); const z1 = -x * Math.sin(pose.yaw) + z * Math.cos(pose.yaw);
  const y2 = y * Math.cos(pose.pitch) - z1 * Math.sin(pose.pitch); const z2 = y * Math.sin(pose.pitch) + z1 * Math.cos(pose.pitch);
  return [x1 * Math.cos(pose.roll) - y2 * Math.sin(pose.roll), x1 * Math.sin(pose.roll) + y2 * Math.cos(pose.roll), z2];
}
export function projectPoint(point: Vector3, pose: FlowerVisionPose, width: number, height: number): ProjectedPoint {
  const [x, y, z] = rotatePoint(point, pose); const factor = CAMERA_DISTANCE / (CAMERA_DISTANCE - z); const radius = Math.min(width, height) * SPHERE_RADIUS_RATIO * pose.scale;
  return { x: width / 2 + x * radius * factor, y: height / 2 - y * radius * factor, z, factor };
}
export function depthBucket(z: number): number { return Math.max(0, Math.min(DEPTH_BUCKETS - 1, Math.floor((z + 1) / 2 * DEPTH_BUCKETS))); }
export function drawFlowerVision(context: CanvasRenderingContext2D, geometry: FlowerVisionGeometry, pose: FlowerVisionPose, width: number, height: number, pixelRatio: number): void {
  context.fillStyle = BACKGROUND_COLOR; context.fillRect(0, 0, width, height);
  const radius = Math.min(width, height) * SPHERE_RADIUS_RATIO * pose.scale;
  context.beginPath(); context.arc(width / 2, height / 2, radius * 1.002, 0, Math.PI * 2); context.strokeStyle = `rgba(${RIM_COLOR.join(",")},${RIM_ALPHA})`; context.lineWidth = RIM_WIDTH_CSS_PX * pixelRatio; context.stroke();
  const buckets: Array<Array<readonly [ProjectedPoint, ProjectedPoint]>> = Array.from({ length: DEPTH_BUCKETS }, () => []);
  for (let circle = 0; circle < geometry.circleCount; circle += 1) for (let point = 0; point < geometry.pointsPerCircle - 1; point += 1) {
    const offset = (circle * geometry.pointsPerCircle + point) * 3;
    const first = projectPoint([geometry.circles[offset], geometry.circles[offset + 1], geometry.circles[offset + 2]], pose, width, height);
    const second = projectPoint([geometry.circles[offset + 3], geometry.circles[offset + 4], geometry.circles[offset + 5]], pose, width, height);
    buckets[depthBucket((first.z + second.z) / 2)].push([first, second]);
  }
  buckets.forEach((segments, bucket) => { if (!segments.length) return; const d = (bucket + 0.5) / DEPTH_BUCKETS; const color = LINE_COLOR_BACK.map((value, index) => Math.round(value + (LINE_COLOR_FRONT[index] - value) * d)); context.beginPath(); segments.forEach(([a, b]) => { context.moveTo(a.x, a.y); context.lineTo(b.x, b.y); }); context.strokeStyle = `rgba(${color.join(",")},${ALPHA_MIN + (ALPHA_MAX - ALPHA_MIN) * d ** ALPHA_GAMMA})`; context.lineWidth = (LINE_WIDTH_MIN_CSS_PX + (LINE_WIDTH_MAX_CSS_PX - LINE_WIDTH_MIN_CSS_PX) * d) * pixelRatio; context.stroke(); });
}
