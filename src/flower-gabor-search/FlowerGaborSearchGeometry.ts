import { GABOR_SIGMA_DEG } from "../flower-gabor/FlowerGaborConstants";
import { gaborFrame, inverseRotatePoint } from "../flower-gabor/FlowerGaborPatch";
import { CAMERA_DISTANCE, SPHERE_RADIUS_RATIO } from "../flower-vision/FlowerVisionConstants";
import { angle, dot, normalize, type Vector3 } from "../flower-vision/FlowerVisionGeometry";
import { rotatePoint } from "../flower-vision/FlowerVisionRenderer";
import { COMPACT_LAYOUT, FIXED_POSE, JACOBIAN_STEP_RAD, MIN_TAP_DIAMETER_CSS_PX, PX_PER_RAD_DIRECTIONS, PX_PER_RAD_PROBE_RAD, SAMPLE_BAND_MARGIN_CSS_PX, SAMPLE_BAND_RATIO, SELECTABLE_MIN_CORE_RADIUS_CSS_PX, SELECTABLE_MIN_MU, STANDARD_LAYOUT, TAP_CAP_MARGIN_DEG, VISUAL_CORE_SIGMAS } from "./FlowerGaborSearchConstants";

export type SearchLayout = typeof STANDARD_LAYOUT | typeof COMPACT_LAYOUT;
export interface TapTarget { tapRadiusRad: number; selectable: boolean; meetsMinimumTap: boolean; }
export interface StageSplit { orientation: "portrait" | "landscape"; sampleRect: Rect; sphereRect: Rect; sphereRadiusCssPx: number; }
export interface Rect { x: number; y: number; width: number; height: number; }
const radians = (degrees: number) => degrees * Math.PI / 180;
const add = (a: Vector3, b: Vector3): Vector3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const scale = (a: Vector3, n: number): Vector3 => [a[0] * n, a[1] * n, a[2] * n];
const screen = (point: Vector3): readonly [number, number] => { const f = CAMERA_DISTANCE / (CAMERA_DISTANCE - point[2]); return [point[0] * f, point[1] * f]; };
function tangent(frameCenter: Vector3): { east: Vector3; north: Vector3 } { const frame = gaborFrame(frameCenter); return { east: frame.east, north: frame.north }; }
function surfacePoint(center: Vector3, direction: Vector3, distance: number): Vector3 { return normalize(add(scale(center, Math.cos(distance)), scale(direction, Math.sin(distance)))); }

export function slotCenters(layout: SearchLayout): Vector3[] {
  const alpha = radians(layout.ringAngleDeg);
  const visible: Vector3[] = [[0, 0, 1], ...layout.ringAzimuthsDeg.map((degrees) => {
    const beta = radians(degrees); return [Math.sin(alpha) * Math.cos(beta), Math.sin(alpha) * Math.sin(beta), Math.cos(alpha)] as Vector3;
  })];
  return visible.map((center) => inverseRotatePoint(center, FIXED_POSE));
}
export function surfaceOrientationForScreen(center: Vector3, _frame: ReturnType<typeof gaborFrame>, pose: typeof FIXED_POSE, screenCarrierDeg: number): number {
  const { east, north } = tangent(center); const h = JACOBIAN_STEP_RAD; const base = screen(rotatePoint(center, pose));
  const e = screen(rotatePoint(surfacePoint(center, east, h), pose)); const n = screen(rotatePoint(surfacePoint(center, north, h), pose));
  const a = (e[0] - base[0]) / h, b = (n[0] - base[0]) / h, c = (e[1] - base[1]) / h, d = (n[1] - base[1]) / h;
  const line = radians(screenCarrierDeg + 90); const sx = Math.cos(line), sy = Math.sin(line); const det = a * d - b * c;
  if (Math.abs(det) < 1e-12) return 0;
  const t1 = (d * sx - b * sy) / det, t2 = (-c * sx + a * sy) / det;
  return ((Math.atan2(t2, t1) * 180 / Math.PI - 90) % 180 + 180) % 180;
}
export function cssPxPerRadMin(center: Vector3, _frame: ReturnType<typeof gaborFrame>, pose: typeof FIXED_POSE, sphereRadiusCssPx: number): number {
  const { east, north } = tangent(center); const base = screen(rotatePoint(center, pose)); let smallest = Infinity;
  for (let index = 0; index < PX_PER_RAD_DIRECTIONS; index += 1) { const phase = 2 * Math.PI * index / PX_PER_RAD_DIRECTIONS; const direction = normalize(add(scale(east, Math.cos(phase)), scale(north, Math.sin(phase)))); const p = screen(rotatePoint(surfacePoint(center, direction, PX_PER_RAD_PROBE_RAD), pose)); smallest = Math.min(smallest, Math.hypot(p[0] - base[0], p[1] - base[1]) * sphereRadiusCssPx / PX_PER_RAD_PROBE_RAD); }
  return smallest;
}
export function facing(center: Vector3, pose: typeof FIXED_POSE): number { const r = rotatePoint(center, pose); return dot(r, normalize([-r[0], -r[1], CAMERA_DISTANCE - r[2]])); }
export function tapTargets(centers: readonly Vector3[], frames: readonly ReturnType<typeof gaborFrame>[], pose: typeof FIXED_POSE, sphereRadiusCssPx: number): TapTarget[] {
  const sigma = radians(GABOR_SIGMA_DEG); return centers.map((center, index) => { const k = cssPxPerRadMin(center, frames[index], pose, sphereRadiusCssPx); const need = MIN_TAP_DIAMETER_CSS_PX / 2 / k; const visual = VISUAL_CORE_SIGMAS * sigma; const cap = Math.min(...centers.filter((_, other) => other !== index).map((other) => angle(center, other))) / 2 - radians(TAP_CAP_MARGIN_DEG); return { tapRadiusRad: Math.min(Math.max(need, visual), cap), meetsMinimumTap: need <= cap, selectable: facing(center, pose) >= SELECTABLE_MIN_MU && k * visual >= SELECTABLE_MIN_CORE_RADIUS_CSS_PX }; });
}
export function chooseLayout(sphereRadiusCssPx: number): { layout: SearchLayout; belowMinimumTap: boolean } { const standard = slotCenters(STANDARD_LAYOUT); const standardTargets = tapTargets(standard, standard.map(gaborFrame), FIXED_POSE, sphereRadiusCssPx); if (standardTargets.every((target) => target.meetsMinimumTap)) return { layout: STANDARD_LAYOUT, belowMinimumTap: false }; const compact = slotCenters(COMPACT_LAYOUT); const compactTargets = tapTargets(compact, compact.map(gaborFrame), FIXED_POSE, sphereRadiusCssPx); return { layout: COMPACT_LAYOUT, belowMinimumTap: !compactTargets.every((target) => target.meetsMinimumTap) }; }
export function splitStage(cssWidth: number, cssHeight: number): StageSplit { const portrait = cssWidth < cssHeight; const main = portrait ? cssHeight : cssWidth; const crossSize = portrait ? cssWidth : cssHeight; let radius = 0.40 * Math.min(crossSize, main); let band = SAMPLE_BAND_RATIO * radius + SAMPLE_BAND_MARGIN_CSS_PX; radius = 0.40 * Math.min(crossSize, Math.max(1, main - band)); band = Math.max(1, SAMPLE_BAND_RATIO * radius + SAMPLE_BAND_MARGIN_CSS_PX); const remaining = Math.max(1, main - band); const sampleRect = portrait ? { x: 0, y: 0, width: Math.max(1, cssWidth), height: band } : { x: 0, y: 0, width: band, height: Math.max(1, cssHeight) }; const sphereRect = portrait ? { x: 0, y: band, width: Math.max(1, cssWidth), height: remaining } : { x: band, y: 0, width: remaining, height: Math.max(1, cssHeight) }; return { orientation: portrait ? "portrait" : "landscape", sampleRect, sphereRect, sphereRadiusCssPx: Math.min(sphereRect.width, sphereRect.height) * SPHERE_RADIUS_RATIO }; }
export function ringPoint(center: Vector3, frame: ReturnType<typeof gaborFrame>, radius: number, phase: number): Vector3 { return surfacePoint(center, normalize(add(scale(frame.east, Math.cos(phase)), scale(frame.north, Math.sin(phase)))), radius); }
