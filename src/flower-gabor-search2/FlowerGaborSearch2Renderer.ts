import { RING_EXTRA_DEG, RING_SAMPLES, RING_WIDTH_CSS_PX } from "../flower-gabor-search/FlowerGaborSearchConstants";
import { facing, ringPoint, type Rect } from "../flower-gabor-search/FlowerGaborSearchGeometry";
import { GABOR_CUTOFF_SIGMAS } from "../flower-gabor/FlowerGaborConstants";
import { gaborSample, inverseRotatePoint, screenToSurface, type GaborFrame, type GaborSample } from "../flower-gabor/FlowerGaborPatch";
import { drawFlowerGabor } from "../flower-gabor/FlowerGaborRenderer";
import type { LineMask } from "../flower-gabor/FlowerGaborLineMask";
import { CAMERA_DISTANCE, SPHERE_RADIUS_RATIO } from "../flower-vision/FlowerVisionConstants";
import { dot } from "../flower-vision/FlowerVisionGeometry";
import { getFlowerVisionGeometry } from "../flower-vision/FlowerVisionGeometry";
import { rotatePoint } from "../flower-vision/FlowerVisionRenderer";
import { MEAN_LUMINANCE } from "../gabor/GaborRenderer";
import { CANDIDATE_SIGMA_DEG, SAMPLE2_BAND_MARGIN_CSS_PX, SEARCH2_CONTRAST, type Pose } from "./FlowerGaborSearch2Constants";
import { candidateWavelengthDeg, type Search2Trial } from "./FlowerGaborSearch2Trials";
import type { Search2StageSplit } from "./FlowerGaborSearch2Grid";

const radians = (value: number) => value * Math.PI / 180;
const clipped = (value: number) => Math.max(0, Math.min(255, Math.round(value)));

/**
 * 球の正面(z=1)付近での、1ラジアンあたりの見た目の拡大率(`CAMERA_DISTANCE`の透視投影による)。
 * 見本を「正解が球の正面中心に来ている」ものとして描くときの基準に使う(revision4 2-1)。
 */
export const CENTER_MAGNIFICATION = CAMERA_DISTANCE / (CAMERA_DISTANCE - 1);
/** 見本を描く仮想のフレーム：中心が画面の正面(0,0,1)にあるとみなす。east/northは画面のx・y軸と一致する。 */
const SAMPLE_VIRTUAL_FRAME: GaborFrame = { center: [0, 0, 1], north: [0, 1, 0], east: [1, 0, 0] };

export interface FeedbackRing2 { candidateIndex: number; color: string; opacity: number; radiusRad: number; }
export interface CandidateLayer2 { canvas: HTMLCanvasElement; x: number; y: number; width: number; height: number; }
export interface CandidateLayerBounds { left: number; top: number; boxWidth: number; boxHeight: number; canvasWidth: number; canvasHeight: number; scaleFactor: number; }

function deviceRect(rect: Rect, ratio: number): Rect {
  return {
    x: Math.round(rect.x * ratio), y: Math.round(rect.y * ratio),
    width: Math.max(1, Math.round(rect.width * ratio)), height: Math.max(1, Math.round(rect.height * ratio)),
  };
}

export const CANDIDATE_CORE_CUTOFF_SIGMAS = GABOR_CUTOFF_SIGMAS;

/**
 * 候補の層が覆う範囲（デバイスpx、球の領域の中に切りつめ）と、`maxSamples`に収めるための
 * 計算の倍率・Canvasの大きさ。Canvasを作らない純粋関数にして、テストしやすくしている。
 */
export function computeCandidateLayerBounds(
  split: Search2StageSplit, ratio: number, trial: Search2Trial, pose: Pose, maxSamples: number,
): CandidateLayerBounds {
  const rect = deviceRect(split.sphereDrawRect, ratio);
  const clip = deviceRect(split.sphereRect, ratio);
  const sphereRadius = Math.min(rect.width, rect.height) * SPHERE_RADIUS_RATIO * pose.scale;
  const cx = rect.width / 2, cy = rect.height / 2;
  const coreRadiusRad = radians(CANDIDATE_SIGMA_DEG * GABOR_CUTOFF_SIGMAS);

  // 球全体ではなく、見えている(μ>0)候補だけを対象にすることで、同じ計算点数の予算でも
  // 縞がくっきり描けるようにする(revision4 2-1-3)。見えている候補が1つもない(通常起きない)
  // ときは、全体を対象にする今までの動きにフォールバックする。
  const visible = trial.candidates.filter((candidate) => facing(candidate.center, pose) > 0);
  const targets = visible.length > 0 ? visible : trial.candidates;

  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const candidate of targets) {
    for (let index = 0; index < RING_SAMPLES; index += 1) {
      const phase = 2 * Math.PI * index / RING_SAMPLES;
      const boundaryPoint = ringPoint(candidate.center, candidate.frame, coreRadiusRad, phase);
      const rotated = rotatePoint(boundaryPoint, pose);
      const factor = CAMERA_DISTANCE / (CAMERA_DISTANCE - rotated[2]);
      const x = cx + rotated[0] * sphereRadius * factor;
      const y = cy - rotated[1] * sphereRadius * factor;
      if (x < minX) minX = x; if (x > maxX) maxX = x;
      if (y < minY) minY = y; if (y > maxY) maxY = y;
    }
  }
  const clipLeft = clip.x - rect.x, clipTop = clip.y - rect.y;
  const clipRight = clipLeft + clip.width, clipBottom = clipTop + clip.height;
  const left = Math.max(0, clipLeft, Math.floor(minX));
  const top = Math.max(0, clipTop, Math.floor(minY));
  const right = Math.min(rect.width, clipRight, Math.ceil(maxX));
  const bottom = Math.min(rect.height, clipBottom, Math.ceil(maxY));
  const boxWidth = Math.max(1, right - left);
  const boxHeight = Math.max(1, bottom - top);

  const scaleFactor = Math.min(1, Math.sqrt(maxSamples / (boxWidth * boxHeight)));
  const canvasWidth = Math.max(1, Math.round(boxWidth * scaleFactor));
  const canvasHeight = Math.max(1, Math.round(boxHeight * scaleFactor));
  return { left, top, boxWidth, boxHeight, canvasWidth, canvasHeight, scaleFactor };
}

/**
 * 候補を`candidates`の順（slotの順）に「上に重ねる」合成をする純粋関数。
 * 同じ画素に複数の候補が重なるとき、あとから渡した（slotの大きい）ほうが上になる。
 */
export function composeGaborSamples(samples: readonly GaborSample[]): GaborSample {
  let color = 0;
  let alpha = 0;
  for (const sample of samples) {
    color = sample.alpha * sample.luminance + (1 - sample.alpha) * color;
    alpha = sample.alpha + (1 - sample.alpha) * alpha;
  }
  return { luminance: alpha > 0 ? color / alpha : MEAN_LUMINANCE, alpha };
}

/**
 * 9つの候補の層を作る。`maxSamples`が小さいほど粗い解像度で計算し、拡大して返す
 * （回っている間は`MOVING_LAYER_MAX_SAMPLES`、止まったら`Infinity`で1回だけ呼ぶ）。
 */
export function buildSearch2CandidateLayer(
  split: Search2StageSplit, ratio: number, trial: Search2Trial, pose: Pose, maxSamples: number,
): CandidateLayer2 {
  const rect = deviceRect(split.sphereDrawRect, ratio);
  const sphereRadius = Math.min(rect.width, rect.height) * SPHERE_RADIUS_RATIO * pose.scale;
  const cx = rect.width / 2, cy = rect.height / 2;
  const coreRadiusRad = radians(CANDIDATE_SIGMA_DEG * GABOR_CUTOFF_SIGMAS);
  const cutoffDot = Math.cos(coreRadiusRad);
  const bounds = computeCandidateLayerBounds(split, ratio, trial, pose, maxSamples);
  const { left, top, boxWidth, boxHeight, canvasWidth, canvasHeight, scaleFactor } = bounds;

  const canvas = document.createElement("canvas");
  canvas.width = canvasWidth;
  canvas.height = canvasHeight;
  const context = canvas.getContext("2d")!;
  const image = context.createImageData(canvasWidth, canvasHeight);

  for (let row = 0; row < canvasHeight; row += 1) {
    for (let column = 0; column < canvasWidth; column += 1) {
      const deviceX = left + (column + 0.5) / scaleFactor;
      const deviceY = top + (row + 0.5) / scaleFactor;
      const hit = screenToSurface((deviceX - cx) / sphereRadius, (cy - deviceY) / sphereRadius);
      if (!hit) continue;
      const q = inverseRotatePoint(hit.point, pose);
      const samples: GaborSample[] = [];
      for (const candidate of trial.candidates) {
        if (dot(q, candidate.center) < cutoffDot) continue;
        samples.push(gaborSample(q, candidate.frame, candidate.orientationDeg, hit.mu, { wavelengthDeg: candidateWavelengthDeg(candidate), phaseDeg: candidate.pattern.phaseDeg, contrast: SEARCH2_CONTRAST }));
      }
      const composed = composeGaborSamples(samples);
      if (composed.alpha <= 0) continue;
      const offset = (row * canvasWidth + column) * 4;
      image.data[offset] = image.data[offset + 1] = image.data[offset + 2] = clipped(composed.luminance);
      image.data[offset + 3] = clipped(composed.alpha * 255);
    }
  }
  context.putImageData(image, 0, 0);
  return { canvas, x: left, y: top, width: boxWidth, height: boxHeight };
}

/**
 * 見本の大きさの基準。σ(css px)＝正解候補が球の正面中心に来たときの見た目の大きさ
 * （CANDIDATE_SIGMA_DEG(ラジアン) × 球の半径(css px) × CENTER_MAGNIFICATION）。
 * 見本の帯に入りきらないときだけ、帯の短い辺から余白を引いて6で割った上限まで、
 * σ・λを同じ比率で縮める(revision4 2-1-1)。
 */
export function sampleMetrics(split: Search2StageSplit, trial: Search2Trial): { sigma: number; lambda: number; radiusCssPx: number } {
  const centerCandidate = trial.candidates[trial.correctSlot];
  const k0 = split.sphereRadiusCssPx * CENTER_MAGNIFICATION;
  let sigma = radians(CANDIDATE_SIGMA_DEG) * k0;
  const maximum = Math.max(1, (Math.min(split.sampleRect.width, split.sampleRect.height) - SAMPLE2_BAND_MARGIN_CSS_PX) / 6);
  const shrink = sigma > maximum ? maximum / sigma : 1;
  sigma *= shrink;
  const lambda = radians(candidateWavelengthDeg(centerCandidate)) * k0 * shrink;
  return { sigma, lambda, radiusCssPx: split.sphereRadiusCssPx * shrink };
}

/**
 * 見本を、球の候補の層(buildSearch2CandidateLayer)と全く同じ計算(screenToSurface→gaborSample)で描く。
 * 「半径radiusCssPxの球の正面の中心に正解の候補が来ている」とみなし、見本の向きを正解の今の
 * 画面上の向きに合わせる(revision4 2-1-2)。黒背景の上に明るさ×不透明度で合成する。
 */
function drawSample2(context: CanvasRenderingContext2D, split: Search2StageSplit, ratio: number, trial: Search2Trial, sampleOrientationDeg: number): void {
  const rect = split.sampleRect, centerCandidate = trial.candidates[trial.correctSlot];
  const { sigma, radiusCssPx } = sampleMetrics(split, trial);
  const extentCssPx = Math.max(1, Math.ceil(GABOR_CUTOFF_SIGMAS * sigma));
  const extentDevicePx = Math.max(1, Math.round(extentCssPx * ratio));
  const size = 2 * extentDevicePx + 1;
  const sphereRadiusDevicePx = radiusCssPx * ratio;
  const off = document.createElement("canvas");
  off.width = off.height = size;
  const offContext = off.getContext("2d")!;
  const image = offContext.createImageData(size, size);
  const parameters = {
    wavelengthDeg: candidateWavelengthDeg(centerCandidate), sigmaDeg: CANDIDATE_SIGMA_DEG,
    phaseDeg: centerCandidate.pattern.phaseDeg, contrast: SEARCH2_CONTRAST,
  };
  for (let row = 0; row < size; row += 1) {
    for (let column = 0; column < size; column += 1) {
      const x = column - extentDevicePx, y = extentDevicePx - row;
      const hit = screenToSurface(x / sphereRadiusDevicePx, y / sphereRadiusDevicePx);
      if (!hit) continue;
      const sample = gaborSample(hit.point, SAMPLE_VIRTUAL_FRAME, sampleOrientationDeg, hit.mu, parameters);
      if (sample.alpha <= 0) continue;
      const offset = (row * size + column) * 4;
      image.data[offset] = image.data[offset + 1] = image.data[offset + 2] = clipped(sample.luminance);
      image.data[offset + 3] = clipped(sample.alpha * 255);
    }
  }
  offContext.putImageData(image, 0, 0);
  context.drawImage(
    off,
    Math.round((rect.x + rect.width / 2) * ratio) - extentDevicePx,
    Math.round((rect.y + rect.height / 2) * ratio) - extentDevicePx,
    size, size,
  );
}

function drawRing2(
  context: CanvasRenderingContext2D, rect: Rect, pose: Pose, ratio: number, trial: Search2Trial, ring: FeedbackRing2,
): void {
  const candidate = trial.candidates[ring.candidateIndex];
  if (!candidate) return;
  const radius = ring.radiusRad + radians(RING_EXTRA_DEG);
  const sphereRadius = Math.min(rect.width, rect.height) * SPHERE_RADIUS_RATIO * pose.scale;
  context.beginPath();
  for (let index = 0; index <= RING_SAMPLES; index += 1) {
    const point = rotatePoint(ringPoint(candidate.center, candidate.frame, radius, 2 * Math.PI * index / RING_SAMPLES), pose);
    const factor = CAMERA_DISTANCE / (CAMERA_DISTANCE - point[2]);
    const x = rect.x + rect.width / 2 + point[0] * sphereRadius * factor;
    const y = rect.y + rect.height / 2 - point[1] * sphereRadius * factor;
    if (index === 0) context.moveTo(x, y); else context.lineTo(x, y);
  }
  context.strokeStyle = ring.color;
  context.globalAlpha = ring.opacity;
  context.lineWidth = RING_WIDTH_CSS_PX * ratio;
  context.stroke();
  context.globalAlpha = 1;
}

export function drawSearch2(
  context: CanvasRenderingContext2D, canvas: HTMLCanvasElement, split: Search2StageSplit, ratio: number,
  trial: Search2Trial | undefined, pose: Pose, frequency: number, sampleOrientationDeg: number,
  layer: CandidateLayer2 | undefined, rings: readonly FeedbackRing2[], curtain: number,
  flowerLinesPlain = false, appear = 1,
): void {
  context.fillStyle = "#000";
  context.fillRect(0, 0, canvas.width, canvas.height);
  if (trial && appear > 0) {
    context.globalAlpha = appear;
    drawSample2(context, split, ratio, trial, sampleOrientationDeg);
    context.globalAlpha = 1;
  }
  const clip = deviceRect(split.sphereRect, ratio);
  const rect = deviceRect(split.sphereDrawRect, ratio);
  const lineMask: LineMask | undefined = trial && !flowerLinesPlain
    ? { patches: trial.candidates.map((candidate) => ({ center: candidate.center, sigmaRad: radians(CANDIDATE_SIGMA_DEG) })), strength: appear }
    : undefined;
  context.save();
  context.beginPath();
  context.rect(clip.x, clip.y, clip.width, clip.height);
  context.clip();
  context.save();
  context.translate(rect.x, rect.y);
  drawFlowerGabor(context, getFlowerVisionGeometry(frequency), pose, rect.width, rect.height, ratio, undefined, 0, lineMask);
  context.restore();
  if (layer && appear > 0) {
    context.imageSmoothingEnabled = true;
    context.globalAlpha = appear;
    context.drawImage(layer.canvas, rect.x + layer.x, rect.y + layer.y, layer.width, layer.height);
    context.globalAlpha = 1;
  }
  if (trial) rings.forEach((ring) => drawRing2(context, rect, pose, ratio, trial, ring));
  context.restore();
  if (curtain > 0) {
    context.fillStyle = `rgba(0,0,0,${curtain})`;
    context.fillRect(0, 0, canvas.width, canvas.height);
  }
}
