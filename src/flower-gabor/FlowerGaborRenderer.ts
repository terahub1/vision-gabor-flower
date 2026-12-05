import { ALPHA_GAMMA, ALPHA_MAX, ALPHA_MIN, BACKGROUND_COLOR, DEPTH_BUCKETS, LINE_COLOR_BACK, LINE_COLOR_FRONT, LINE_WIDTH_MAX_CSS_PX, LINE_WIDTH_MIN_CSS_PX, RIM_ALPHA, RIM_COLOR, RIM_WIDTH_CSS_PX, SPHERE_RADIUS_RATIO } from "../flower-vision/FlowerVisionConstants";
import { angle, getFlowerVisionGeometry, normalize, type FlowerVisionGeometry, type Vector3 } from "../flower-vision/FlowerVisionGeometry";
import { depthBucket, projectPoint, rotatePoint, type ProjectedPoint } from "../flower-vision/FlowerVisionRenderer";
import type { FlowerVisionPose } from "../flower-vision/FlowerVisionMotion";
import { GABOR_CUTOFF_SIGMAS, GABOR_SIGMA_DEG, PATCH_BOUNDARY_SAMPLES } from "./FlowerGaborConstants";
import { gaborSample, inverseRotatePoint, screenToSurface, type GaborFrame } from "./FlowerGaborPatch";
import { lineKeepAtScreen, LINE_MASK_LEVELS, LINE_MASK_OUTER_SIGMAS, LINE_MASK_SUBDIVIDE, type LineMask } from "./FlowerGaborLineMask";

export interface GaborRenderOptions { readonly frame: GaborFrame; readonly orientationDeg: number; }
type Segment = readonly [ProjectedPoint, ProjectedPoint];
const patchCanvases = new WeakMap<CanvasRenderingContext2D, HTMLCanvasElement>();
const toRadians = (degrees: number) => degrees * Math.PI / 180;
const combine = (a: Vector3, aScale: number, b: Vector3, bScale: number): Vector3 => [a[0] * aScale + b[0] * bScale, a[1] * aScale + b[1] * bScale, a[2] * aScale + b[2] * bScale];
const mix = (a: Vector3, b: Vector3, t: number): Vector3 => normalize(combine(a, 1 - t, b, t));

function nearMask(first: Vector3, second: Vector3, mask: LineMask): boolean {
  if (!mask.patches.length) return false;
  const mid = mix(first, second, 0.5);
  const length = angle(first, second);
  return mask.patches.some((patch) => angle(mid, patch.center) <= LINE_MASK_OUTER_SIGMAS * patch.sigmaRad + length);
}

function segmentKeepLevel(midRaw: Vector3, pose: FlowerVisionPose, width: number, height: number, mask: LineMask): number {
  const radius = Math.min(width, height) * SPHERE_RADIUS_RATIO * pose.scale;
  const projected = projectPoint(midRaw, pose, width, height);
  const x = (projected.x - width / 2) / radius, y = (height / 2 - projected.y) / radius;
  const keep = lineKeepAtScreen(x, y, pose, mask);
  return Math.round(Math.max(0, Math.min(1, keep)) * LINE_MASK_LEVELS);
}

export function drawFlowerGabor(
  context: CanvasRenderingContext2D,
  geometry: FlowerVisionGeometry,
  pose: FlowerVisionPose,
  width: number,
  height: number,
  pixelRatio: number,
  gabor: GaborRenderOptions | undefined,
  curtain: number,
  lineMask?: LineMask,
): void {
  context.fillStyle = BACKGROUND_COLOR; context.fillRect(0, 0, width, height);
  const radius = Math.min(width, height) * SPHERE_RADIUS_RATIO * pose.scale;
  context.beginPath(); context.arc(width / 2, height / 2, radius * 1.002, 0, Math.PI * 2); context.strokeStyle = `rgba(${RIM_COLOR.join(",")},${RIM_ALPHA})`; context.lineWidth = RIM_WIDTH_CSS_PX * pixelRatio; context.stroke();
  if (!lineMask) {
    const buckets: Array<Array<Segment>> = Array.from({ length: DEPTH_BUCKETS }, () => []);
    for (let circle = 0; circle < geometry.circleCount; circle += 1) for (let point = 0; point < geometry.pointsPerCircle - 1; point += 1) {
      const offset = (circle * geometry.pointsPerCircle + point) * 3;
      const first = projectPoint([geometry.circles[offset], geometry.circles[offset + 1], geometry.circles[offset + 2]], pose, width, height);
      const second = projectPoint([geometry.circles[offset + 3], geometry.circles[offset + 4], geometry.circles[offset + 5]], pose, width, height);
      buckets[depthBucket((first.z + second.z) / 2)].push([first, second]);
    }
    buckets.forEach((segments, bucket) => { if (!segments.length) return; const d = (bucket + 0.5) / DEPTH_BUCKETS; const color = LINE_COLOR_BACK.map((value, index) => Math.round(value + (LINE_COLOR_FRONT[index] - value) * d)); context.beginPath(); segments.forEach(([a, b]) => { context.moveTo(a.x, a.y); context.lineTo(b.x, b.y); }); context.strokeStyle = `rgba(${color.join(",")},${ALPHA_MIN + (ALPHA_MAX - ALPHA_MIN) * d ** ALPHA_GAMMA})`; context.lineWidth = (LINE_WIDTH_MIN_CSS_PX + (LINE_WIDTH_MAX_CSS_PX - LINE_WIDTH_MIN_CSS_PX) * d) * pixelRatio; context.stroke(); });
  } else {
    const buckets: Array<Array<Array<Segment>>> = Array.from({ length: DEPTH_BUCKETS }, () => Array.from({ length: LINE_MASK_LEVELS }, () => []));
    for (let circle = 0; circle < geometry.circleCount; circle += 1) for (let point = 0; point < geometry.pointsPerCircle - 1; point += 1) {
      const offset = (circle * geometry.pointsPerCircle + point) * 3;
      const rawFirst: Vector3 = [geometry.circles[offset], geometry.circles[offset + 1], geometry.circles[offset + 2]];
      const rawSecond: Vector3 = [geometry.circles[offset + 3], geometry.circles[offset + 4], geometry.circles[offset + 5]];
      const parts = nearMask(rawFirst, rawSecond, lineMask) ? LINE_MASK_SUBDIVIDE : 1;
      for (let part = 0; part < parts; part += 1) {
        const t0 = part / parts, t1 = (part + 1) / parts;
        const subFirstRaw = t0 === 0 ? rawFirst : mix(rawFirst, rawSecond, t0);
        const subSecondRaw = t1 === 1 ? rawSecond : mix(rawFirst, rawSecond, t1);
        const subFirst = projectPoint(subFirstRaw, pose, width, height);
        const subSecond = projectPoint(subSecondRaw, pose, width, height);
        const level = segmentKeepLevel(mix(subFirstRaw, subSecondRaw, 0.5), pose, width, height, lineMask);
        if (level <= 0) continue;
        buckets[depthBucket((subFirst.z + subSecond.z) / 2)][level - 1].push([subFirst, subSecond]);
      }
    }
    buckets.forEach((levels, bucket) => {
      const d = (bucket + 0.5) / DEPTH_BUCKETS;
      const color = LINE_COLOR_BACK.map((value, index) => Math.round(value + (LINE_COLOR_FRONT[index] - value) * d));
      const baseAlpha = ALPHA_MIN + (ALPHA_MAX - ALPHA_MIN) * d ** ALPHA_GAMMA;
      const lineWidth = (LINE_WIDTH_MIN_CSS_PX + (LINE_WIDTH_MAX_CSS_PX - LINE_WIDTH_MIN_CSS_PX) * d) * pixelRatio;
      levels.forEach((segments, levelIndex) => {
        if (!segments.length) return;
        context.beginPath();
        segments.forEach(([a, b]) => { context.moveTo(a.x, a.y); context.lineTo(b.x, b.y); });
        context.strokeStyle = `rgba(${color.join(",")},${baseAlpha * (levelIndex + 1) / LINE_MASK_LEVELS})`;
        context.lineWidth = lineWidth;
        context.stroke();
      });
    });
  }
  if (gabor) drawPatch(context, pose, width, height, pixelRatio, gabor);
  const veil = Math.max(0, Math.min(1, curtain));
  if (veil > 0) { context.fillStyle = `rgba(0,0,0,${veil})`; context.fillRect(0, 0, width, height); }
}

function drawPatch(
  context: CanvasRenderingContext2D,
  pose: FlowerVisionPose,
  width: number,
  height: number,
  pixelRatio: number,
  gabor: GaborRenderOptions,
): void {
  const centerRotated = rotatePoint(gabor.frame.center, pose);
  const radiusRadians = toRadians(GABOR_SIGMA_DEG * GABOR_CUTOFF_SIGMAS);
  if (centerRotated[2] < -Math.sin(radiusRadians)) return;
  const boundary: ProjectedPoint[] = [];
  for (let index = 0; index < PATCH_BOUNDARY_SAMPLES; index += 1) {
    const theta = 2 * Math.PI * index / PATCH_BOUNDARY_SAMPLES;
    const tangent = combine(gabor.frame.east, Math.cos(theta), gabor.frame.north, Math.sin(theta));
    const point = combine(gabor.frame.center, Math.cos(radiusRadians), tangent, Math.sin(radiusRadians));
    boundary.push(projectPoint(point, pose, width, height));
  }
  const cssLeft = Math.max(0, Math.floor(Math.min(...boundary.map((point) => point.x)) / pixelRatio) - 1);
  const cssTop = Math.max(0, Math.floor(Math.min(...boundary.map((point) => point.y)) / pixelRatio) - 1);
  const cssRight = Math.min(Math.ceil(width / pixelRatio), Math.ceil(Math.max(...boundary.map((point) => point.x)) / pixelRatio) + 1);
  const cssBottom = Math.min(Math.ceil(height / pixelRatio), Math.ceil(Math.max(...boundary.map((point) => point.y)) / pixelRatio) + 1);
  const patchWidth = cssRight - cssLeft;
  const patchHeight = cssBottom - cssTop;
  if (patchWidth <= 0 || patchHeight <= 0) return;

  let patchCanvas = patchCanvases.get(context);
  if (!patchCanvas) { patchCanvas = document.createElement("canvas"); patchCanvases.set(context, patchCanvas); }
  patchCanvas.width = patchWidth;
  patchCanvas.height = patchHeight;
  const patchContext = patchCanvas.getContext("2d");
  if (!patchContext) return;
  const image = patchContext.createImageData(patchWidth, patchHeight);
  const screenRadius = Math.min(width, height) * SPHERE_RADIUS_RATIO * pose.scale;
  for (let row = 0; row < patchHeight; row += 1) for (let column = 0; column < patchWidth; column += 1) {
    const screenX = (cssLeft + column + 0.5) * pixelRatio;
    const screenY = (cssTop + row + 0.5) * pixelRatio;
    const hit = screenToSurface((screenX - width / 2) / screenRadius, (height / 2 - screenY) / screenRadius);
    if (!hit) continue;
    const localPoint = inverseRotatePoint(hit.point, pose);
    const sample = gaborSample(localPoint, gabor.frame, gabor.orientationDeg, hit.mu);
    const offset = (row * patchWidth + column) * 4;
    const brightness = Math.max(0, Math.min(255, Math.round(sample.luminance)));
    image.data[offset] = image.data[offset + 1] = image.data[offset + 2] = brightness;
    image.data[offset + 3] = Math.round(sample.alpha * 255);
  }
  patchContext.putImageData(image, 0, 0);
  context.drawImage(patchCanvas, cssLeft * pixelRatio, cssTop * pixelRatio, patchWidth * pixelRatio, patchHeight * pixelRatio);
}

export function drawDefaultFlowerGabor(
  context: CanvasRenderingContext2D,
  frequency: number,
  pose: FlowerVisionPose,
  width: number,
  height: number,
  pixelRatio: number,
  gabor: GaborRenderOptions | undefined,
  curtain: number,
): void {
  drawFlowerGabor(context, getFlowerVisionGeometry(frequency), pose, width, height, pixelRatio, gabor, curtain);
}
