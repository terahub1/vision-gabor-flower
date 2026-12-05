import { MEAN_LUMINANCE } from "../gabor/GaborRenderer";
import { CAMERA_DISTANCE } from "../flower-vision/FlowerVisionConstants";
import { GABOR_CONTRAST, GABOR_CUTOFF_SIGMAS, GABOR_PHASE_DEG, GABOR_SIGMA_DEG, GABOR_WAVELENGTH_DEG, LIMB_FADE_ENABLED, LIMB_FADE_MU } from "./FlowerGaborConstants";
import { angle, cross, dot, normalize, type Vector3 } from "../flower-vision/FlowerVisionGeometry";
import { rotatePoint } from "../flower-vision/FlowerVisionRenderer";
import type { FlowerVisionPose } from "../flower-vision/FlowerVisionMotion";

export interface GaborFrame { readonly center: Vector3; readonly north: Vector3; readonly east: Vector3; }
export interface GaborSample { readonly luminance: number; readonly alpha: number; }
export interface SurfaceHit { readonly point: Vector3; readonly mu: number; }
export interface GaborParameters {
  readonly wavelengthDeg?: number;
  readonly sigmaDeg?: number;
  readonly cutoffSigmas?: number;
  readonly contrast?: number;
  readonly phaseDeg?: number;
  readonly limbFadeEnabled?: boolean;
  readonly limbFadeMu?: number;
}

const radians = (degrees: number) => degrees * Math.PI / 180;
const multiply = (point: Vector3, scalar: number): Vector3 => [point[0] * scalar, point[1] * scalar, point[2] * scalar];
const subtract = (left: Vector3, right: Vector3): Vector3 => [left[0] - right[0], left[1] - right[1], left[2] - right[2]];

export function gaborCenter(latitudeDeg: number, longitudeDeg: number): Vector3 {
  const latitude = radians(latitudeDeg);
  const longitude = radians(longitudeDeg);
  return [Math.cos(latitude) * Math.sin(longitude), Math.sin(latitude), Math.cos(latitude) * Math.cos(longitude)];
}

export function gaborFrame(center: Vector3): GaborFrame {
  const north = normalize(subtract([0, 1, 0], multiply(center, center[1])));
  return { center, north, east: normalize(cross(north, center)) };
}

export function inverseRotatePoint(point: Vector3, pose: Pick<FlowerVisionPose, "yaw" | "pitch" | "roll">): Vector3 {
  const cr = Math.cos(pose.roll), sr = Math.sin(pose.roll);
  const x1 = point[0] * cr + point[1] * sr;
  const y1 = -point[0] * sr + point[1] * cr;
  const cp = Math.cos(pose.pitch), sp = Math.sin(pose.pitch);
  const y2 = y1 * cp + point[2] * sp;
  const z2 = -y1 * sp + point[2] * cp;
  const cy = Math.cos(pose.yaw), sy = Math.sin(pose.yaw);
  return [x1 * cy - z2 * sy, y2, x1 * sy + z2 * cy];
}

export function screenToSurface(x: number, y: number, cameraDistance = CAMERA_DISTANCE): SurfaceHit | undefined {
  const distanceSquared = cameraDistance * cameraDistance;
  const a = x * x + y * y + distanceSquared;
  const discriminant = distanceSquared * distanceSquared - a * (distanceSquared - 1);
  if (discriminant < 0) return undefined;
  const t = (distanceSquared - Math.sqrt(discriminant)) / a;
  const point: Vector3 = [t * x, t * y, cameraDistance - t * cameraDistance];
  const towardCamera = normalize([0 - point[0], 0 - point[1], cameraDistance - point[2]]);
  return { point, mu: Math.max(0, dot(point, towardCamera)) };
}

export function limbFade(mu: number, enabled = LIMB_FADE_ENABLED, fadeMu = LIMB_FADE_MU): number {
  if (!enabled) return 1;
  const k = Math.max(0, Math.min(1, mu / fadeMu));
  return k * k * (3 - 2 * k);
}

export function gaborSample(
  point: Vector3,
  frame: GaborFrame,
  orientationDeg: number,
  mu: number,
  parameters: GaborParameters = {},
): GaborSample {
  const sigma = radians(parameters.sigmaDeg ?? GABOR_SIGMA_DEG);
  const wavelength = radians(parameters.wavelengthDeg ?? GABOR_WAVELENGTH_DEG);
  const cutoff = parameters.cutoffSigmas ?? GABOR_CUTOFF_SIGMAS;
  const centerProjection = Math.max(-1, Math.min(1, dot(point, frame.center)));
  if (centerProjection < Math.cos(cutoff * sigma)) return { luminance: MEAN_LUMINANCE, alpha: 0 };
  const distance = Math.acos(centerProjection);
  const tangent = subtract(point, multiply(frame.center, centerProjection));
  const tangentLength = Math.hypot(...tangent);
  const u = tangentLength < 1e-9 ? 0 : distance * dot(tangent, frame.east) / tangentLength;
  const v = tangentLength < 1e-9 ? 0 : distance * dot(tangent, frame.north) / tangentLength;
  const theta = radians(orientationDeg);
  const carrier = u * Math.cos(theta) + v * Math.sin(theta);
  const contrast = parameters.contrast ?? GABOR_CONTRAST;
  const phase = radians(parameters.phaseDeg ?? GABOR_PHASE_DEG);
  const luminance = MEAN_LUMINANCE * (1 + contrast * Math.cos(2 * Math.PI * carrier / wavelength + phase));
  const envelope = Math.exp(-(u * u + v * v) / (2 * sigma * sigma));
  const alpha = envelope * limbFade(mu, parameters.limbFadeEnabled ?? LIMB_FADE_ENABLED, parameters.limbFadeMu ?? LIMB_FADE_MU);
  return { luminance, alpha };
}

export function rotateSurfacePoint(point: Vector3, pose: FlowerVisionPose): Vector3 {
  return rotatePoint(point, pose);
}

export function angularDistance(left: Vector3, right: Vector3): number { return angle(left, right); }
