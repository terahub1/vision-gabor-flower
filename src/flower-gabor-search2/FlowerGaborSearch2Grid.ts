import { GABOR_LONGITUDE_DEG } from "../flower-gabor/FlowerGaborConstants";
import { startTimeFor } from "../flower-gabor/FlowerGaborMotion";
import { gaborCenter, gaborFrame, inverseRotatePoint, type GaborFrame } from "../flower-gabor/FlowerGaborPatch";
import { cssPxPerRadMin, facing, type TapTarget } from "../flower-gabor-search/FlowerGaborSearchGeometry";
import { MIN_TAP_DIAMETER_CSS_PX, SELECTABLE_MIN_CORE_RADIUS_CSS_PX, SELECTABLE_MIN_MU, TAP_CAP_MARGIN_DEG, VISUAL_CORE_SIGMAS } from "../flower-gabor-search/FlowerGaborSearchConstants";
import { angle, dot, normalize, type Vector3 } from "../flower-vision/FlowerVisionGeometry";
import { flowerVisionPose, type FlowerVisionPose } from "../flower-vision/FlowerVisionMotion";
import { rotatePoint } from "../flower-vision/FlowerVisionRenderer";
import { SPHERE_RADIUS_RATIO } from "../flower-vision/FlowerVisionConstants";
import { CANDIDATE_DIRECTIONS, CANDIDATE_SIGMA_DEG, PAD_DIAMETER_CSS_PX, PAD_DIAMETER_NARROW_CSS_PX, PAD_GAP_CSS_PX, PAD_GAP_NARROW_CSS_PX, PAD_MARGIN_CSS_PX, PAD_NARROW_BELOW_CSS_PX, SAMPLE2_BAND_RATIO, SAMPLE2_BAND_MARGIN_CSS_PX, type Pose } from "./FlowerGaborSearch2Constants";
const radians = (value: number) => value * Math.PI / 180;
const add = (a: Vector3, b: Vector3): Vector3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const subtract = (a: Vector3, b: Vector3): Vector3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const scale = (a: Vector3, n: number): Vector3 => [a[0] * n, a[1] * n, a[2] * n];
export interface Search2Rect { x: number; y: number; width: number; height: number; }
export interface Search2StageSplit { orientation: "portrait" | "landscape"; sampleRect: Search2Rect; padRect: Search2Rect; sphereRect: Search2Rect; sphereDrawRect: Search2Rect; sphereRadiusCssPx: number; }
export function startPose(latitudeDeg: number): FlowerVisionPose { return flowerVisionPose({ motionTime: startTimeFor(latitudeDeg), motionFactor: 0, pulseFactor: 0, mode: "B", paused: false }); }
export function clusterCenter(latitudeDeg: number): Vector3 { return gaborCenter(latitudeDeg, GABOR_LONGITUDE_DEG); }
const cache = new Map<number, Vector3[]>();
export function candidateCenters(latitudeDeg: number): Vector3[] {
  const old = cache.get(latitudeDeg); if (old) return old;
  const pose = startPose(latitudeDeg), v = rotatePoint(clusterCenter(latitudeDeg), pose), right = normalize(subtract([1, 0, 0], scale(v, v[0])));
  let up = normalize(subtract([0, 1, 0], scale(v, v[1]))); up = normalize(subtract(up, scale(right, dot(up, right))));
  const result = CANDIDATE_DIRECTIONS.map(([a, b, c]) => {
    const d = normalize([a, b, c] as Vector3);
    const point = normalize(add(add(scale(right, d[0]), scale(up, d[1])), scale(v, d[2])));
    return inverseRotatePoint(point, pose);
  });
  cache.set(latitudeDeg, result); return result;
}
export const gridCenters = candidateCenters;
export function search2TapTargets(centers: readonly Vector3[], frames: readonly GaborFrame[], pose: Pose, sphereRadiusCssPx: number): TapTarget[] {
  const sigma = radians(CANDIDATE_SIGMA_DEG);
  return centers.map((center, index) => {
    const k = cssPxPerRadMin(center, frames[index], pose, sphereRadiusCssPx);
    const need = MIN_TAP_DIAMETER_CSS_PX / 2 / k;
    const visual = VISUAL_CORE_SIGMAS * sigma;
    const cap = Math.min(...centers.filter((_, other) => other !== index).map((other) => angle(center, other))) / 2 - radians(TAP_CAP_MARGIN_DEG);
    return {
      tapRadiusRad: Math.min(Math.max(need, visual), cap),
      meetsMinimumTap: need <= cap,
      selectable: facing(center, pose) >= SELECTABLE_MIN_MU && k * visual >= SELECTABLE_MIN_CORE_RADIUS_CSS_PX,
    };
  });
}
export function meetsMinimumTapAt2(latitudeDeg: number, sphereRadiusCssPx: number): boolean {
  const centers = candidateCenters(latitudeDeg);
  const targets = search2TapTargets(centers, centers.map(gaborFrame), startPose(latitudeDeg), sphereRadiusCssPx);
  return targets.filter((target) => target.selectable).every((target) => target.meetsMinimumTap);
}
export function splitStage2(cssWidth: number, cssHeight: number): Search2StageSplit {
  const portrait = cssWidth < cssHeight, q = SPHERE_RADIUS_RATIO, k = SAMPLE2_BAND_RATIO, m = SAMPLE2_BAND_MARGIN_CSS_PX;
  const cross = portrait ? cssWidth : cssHeight, main = portrait ? cssHeight : cssWidth;
  const r0 = Math.min(q * cross, q * Math.max(1, main - m) / (1 + q * k));
  const band = Math.max(1, k * r0 + m);
  const sampleRect = portrait ? { x: 0, y: 0, width: Math.max(1, cssWidth), height: band } : { x: 0, y: 0, width: band, height: Math.max(1, cssHeight) };
  const sphereRect = portrait ? { x: 0, y: band, width: Math.max(1, cssWidth), height: Math.max(1, cssHeight - band) } : { x: band, y: 0, width: Math.max(1, cssWidth - band), height: Math.max(1, cssHeight) };
  const narrow = sphereRect.width < PAD_NARROW_BELOW_CSS_PX;
  const padDiameter = narrow ? PAD_DIAMETER_NARROW_CSS_PX : PAD_DIAMETER_CSS_PX;
  const g = narrow ? PAD_GAP_NARROW_CSS_PX : PAD_GAP_CSS_PX, pm = PAD_MARGIN_CSS_PX;
  const radius = Math.min(q * Math.min(sphereRect.width, sphereRect.height), Math.max(1, (sphereRect.width - padDiameter - g - 2 * pm) / 2));
  // 球＋すき間＋パッドのまとまりを見本の帯を除いた領域の中で中央に置いたときの横位置。
  // パッド自体の位置はこの位置から決め、変えない（warp-flower-gabor-search revision1）。
  const anchorCenterX = sphereRect.x + (sphereRect.width - (2 * radius + g + padDiameter)) / 2 + radius;
  const centerY = sphereRect.y + sphereRect.height / 2;
  const padRect = { x: anchorCenterX + radius + g, y: centerY - padDiameter / 2, width: padDiameter, height: padDiameter };
  // 球だけは画面全体の横の中央に近づける。見本の帯に近づきすぎず(lower)、パッドとのすき間を
  // 今以上に保つ(upper＝anchorCenterX)範囲でいちばん中央(ideal)に近い位置にする。
  const ideal = cssWidth / 2;
  const lower = sphereRect.x + pm + radius;
  const upper = anchorCenterX;
  const centerX = Math.min(Math.max(ideal, lower), upper);
  const side = Math.max(1, radius / q);
  const sphereDrawRect = { x: centerX - side / 2, y: centerY - side / 2, width: side, height: side };
  return { orientation: portrait ? "portrait" : "landscape", sampleRect, padRect, sphereRect, sphereDrawRect, sphereRadiusCssPx: radius };
}
