import { inverseRotatePoint, limbFade, screenToSurface } from "./FlowerGaborPatch";
import { GABOR_CUTOFF_SIGMAS } from "./FlowerGaborConstants";
import { angle, type Vector3 } from "../flower-vision/FlowerVisionGeometry";
import type { FlowerVisionPose } from "../flower-vision/FlowerVisionMotion";

export interface LineMaskPatch { readonly center: Vector3; readonly sigmaRad: number; }
export interface LineMask { readonly patches: readonly LineMaskPatch[]; readonly strength?: number; }

export const LINE_MASK_INNER_SIGMAS = 2;
export const LINE_MASK_OUTER_SIGMAS = GABOR_CUTOFF_SIGMAS;
export const LINE_MASK_LEVELS = 8;
export const LINE_MASK_SUBDIVIDE = 4;

const smoothstep = (value: number) => { const t = Math.max(0, Math.min(1, value)); return t * t * (3 - 2 * t); };

function patchWeight(point: Vector3, patch: LineMaskPatch): number {
  const inner = LINE_MASK_INNER_SIGMAS * patch.sigmaRad;
  const outer = LINE_MASK_OUTER_SIGMAS * patch.sigmaRad;
  const d = angle(point, patch.center);
  if (d <= inner) return 1;
  if (d >= outer) return 0;
  return 1 - smoothstep((d - inner) / (outer - inner));
}

/** 球の座標の点 p（手前の面の点）での線の残し具合（0〜1）。`mask.strength`（0〜1、省略時1）は線よけの強さ。 */
export function lineKeep(p: Vector3, mu: number, mask: LineMask): number {
  let weight = 0;
  for (const patch of mask.patches) weight = Math.max(weight, patchWeight(p, patch));
  return 1 - weight * (mask.strength ?? 1) * limbFade(mu);
}

/** 画面上の点（球の中心が原点、半径1にそろえた x 右・y 上）での線の残し具合。球の外なら1。 */
export function lineKeepAtScreen(x: number, y: number, pose: FlowerVisionPose, mask: LineMask): number {
  const hit = screenToSurface(x, y);
  if (!hit) return 1;
  const point = inverseRotatePoint(hit.point, pose);
  return lineKeep(point, hit.mu, mask);
}
