import { describe, expect, it } from "vitest";
import { facing, surfaceOrientationForScreen } from "../../src/flower-gabor-search/FlowerGaborSearchGeometry";
import { gaborFrame, gaborSample, inverseRotatePoint, screenToSurface } from "../../src/flower-gabor/FlowerGaborPatch";
import { normalize, type Vector3 } from "../../src/flower-vision/FlowerVisionGeometry";
import { CENTER_MAGNIFICATION, computeCandidateLayerBounds, sampleMetrics } from "../../src/flower-gabor-search2/FlowerGaborSearch2Renderer";
import { CANDIDATE_SIGMA_DEG, SAMPLE2_BAND_MARGIN_CSS_PX, SEARCH2_CONTRAST, STRIPE_PATTERNS, type Pose } from "../../src/flower-gabor-search2/FlowerGaborSearch2Constants";
import { candidateWavelengthDeg, createSearch2Session, nextSearch2Trial, type Search2Candidate, type Search2Trial } from "../../src/flower-gabor-search2/FlowerGaborSearch2Trials";
import { splitStage2 } from "../../src/flower-gabor-search2/FlowerGaborSearch2Grid";

const radians = (value: number) => value * Math.PI / 180;
const random = () => 0.42;
const resolved = { latitudeDeg: 20, speedMultiplier: 1, frequency: 3, belowMinimumTap: false };

function buildTrial(): Search2Trial {
  return nextSearch2Trial(createSearch2Session(random), resolved, random);
}

describe("FLOWER × GABOR さがし２ 改訂4：見本の大きさの基準(sampleMetrics)", () => {
  it("sets sigma to CANDIDATE_SIGMA_DEG(rad) × sphereRadiusCssPx × CENTER_MAGNIFICATION when it fits the band", () => {
    expect(CENTER_MAGNIFICATION).toBeCloseTo(4 / 3, 9);
    const trial = buildTrial();
    const split = { sampleRect: { x: 0, y: 0, width: 300, height: 600 }, sphereRadiusCssPx: 200 } as never;
    const { sigma, lambda } = sampleMetrics(split, trial);
    const expectedSigma = radians(CANDIDATE_SIGMA_DEG) * 200 * CENTER_MAGNIFICATION;
    expect(sigma).toBeCloseTo(expectedSigma, 9);
    const correct = trial.candidates[trial.correctSlot];
    expect(lambda).toBeCloseTo(radians(candidateWavelengthDeg(correct)) * 200 * CENTER_MAGNIFICATION, 9);
  });

  it("shrinks sigma and lambda by the same ratio when the sample band is too small to fit it", () => {
    const trial = buildTrial();
    const tinySplit = { sampleRect: { x: 0, y: 0, width: 50, height: 50 }, sphereRadiusCssPx: 200 } as never;
    const { sigma, lambda, radiusCssPx } = sampleMetrics(tinySplit, trial);
    const maximum = (Math.min(50, 50) - SAMPLE2_BAND_MARGIN_CSS_PX) / 6;
    expect(sigma).toBeCloseTo(maximum, 9);
    const correct = trial.candidates[trial.correctSlot];
    const unshrunkSigma = radians(CANDIDATE_SIGMA_DEG) * 200 * CENTER_MAGNIFICATION;
    const shrink = maximum / unshrunkSigma;
    expect(lambda).toBeCloseTo(radians(candidateWavelengthDeg(correct)) * 200 * CENTER_MAGNIFICATION * shrink, 9);
    expect(radiusCssPx).toBeCloseTo(200 * shrink, 9);
  });

  it("does not shrink when the band comfortably fits the sample (sanity: shrink ratio is 1)", () => {
    const trial = buildTrial();
    const roomySplit = { sampleRect: { x: 0, y: 0, width: 1000, height: 1000 }, sphereRadiusCssPx: 200 } as never;
    const { sigma } = sampleMetrics(roomySplit, trial);
    expect(sigma).toBeCloseTo(radians(CANDIDATE_SIGMA_DEG) * 200 * CENTER_MAGNIFICATION, 9);
  });
});

describe("FLOWER × GABOR さがし２ 改訂4：見本と正解を同じ計算で描く(数式レベルの一致)", () => {
  it("matches the sphere's real per-pixel gabor math exactly when a candidate is centred under an arbitrary pose", () => {
    // drawSample2は「半径Rの球の正面中心に正解の候補が来ている」と見なし、画面軸に揃った仮想
    // フレーム(center=[0,0,1], east=[1,0,0], north=[0,1,0])とscreen向きで直接gaborSampleを呼ぶ。
    // これが、実際の候補を同じ向きに正面へ持ってきてbuildSearch2CandidateLayerと同じ経路
    // (inverseRotatePoint→本物のframe→候補のorientationDeg)で計算した場合と数式的に一致する
    // ことを、Canvasを使わずに検証する(このプロジェクトのvitestはDOM無しのnode環境のため)。
    const pose: Pose = { yaw: 0.9, pitch: 0.4, roll: -0.6, scale: 1 };
    const center = inverseRotatePoint([0, 0, 1], pose);
    const frame = gaborFrame(center);
    const screenOrientationDeg = 53;
    const orientationDeg = surfaceOrientationForScreen(center, frame, pose, screenOrientationDeg);
    const params = { wavelengthDeg: 9.5, sigmaDeg: CANDIDATE_SIGMA_DEG, phaseDeg: 180, contrast: SEARCH2_CONTRAST };
    const virtualFrame = { center: [0, 0, 1] as const, east: [1, 0, 0] as const, north: [0, 1, 0] as const };
    const sphereRadiusCssPx = 150;
    for (const [dx, dy] of [[0, 0], [12, -7], [-18, 5], [3, 20], [-25, -11]] as const) {
      const hit = screenToSurface(dx / sphereRadiusCssPx, dy / sphereRadiusCssPx);
      if (!hit) continue;
      const q = inverseRotatePoint(hit.point, pose);
      const sphereSample = gaborSample(q, frame, orientationDeg, hit.mu, params);
      const sampleSample = gaborSample(hit.point, virtualFrame, screenOrientationDeg, hit.mu, params);
      expect(sampleSample.luminance).toBeCloseTo(sphereSample.luminance, 6);
      expect(sampleSample.alpha).toBeCloseTo(sphereSample.alpha, 6);
    }
    // 念のため、このpose・centerの組み合わせが実際に「正面(mu≈1)」であることも確認する。
    expect(facing(center, pose)).toBeCloseTo(1, 6);
  });
});

function makeCandidate(center: Vector3, slot: number): Search2Candidate {
  return { slot, center, frame: gaborFrame(center), pattern: STRIPE_PATTERNS[0], screenOrientationDeg: 0, orientationDeg: 0 };
}

describe("FLOWER × GABOR さがし２ 改訂4：候補の層は見えている候補の範囲だけを計算する", () => {
  it("ignores a clearly-invisible (μ<0) candidate's position entirely when computing the bounds", () => {
    const pose: Pose = { yaw: 0, pitch: 0, roll: 0, scale: 1 };
    const visibleCenter: Vector3 = [0, 0, 1];
    const hiddenCenter = normalize([0.9, 0, -0.4] as Vector3);
    expect(facing(visibleCenter, pose)).toBeGreaterThan(0);
    expect(facing(hiddenCenter, pose)).toBeLessThan(0);
    const split = splitStage2(1280, 720);
    const trialBoth: Search2Trial = {
      latitudeDeg: 20, speedMultiplier: 1, frequency: 3, startPose: pose, correctSlot: 0,
      candidates: [makeCandidate(visibleCenter, 0), makeCandidate(hiddenCenter, 1)],
    };
    const trialVisibleOnly: Search2Trial = { ...trialBoth, candidates: [makeCandidate(visibleCenter, 0)] };
    const boundsBoth = computeCandidateLayerBounds(split, 1, trialBoth, pose, 90_000);
    const boundsVisibleOnly = computeCandidateLayerBounds(split, 1, trialVisibleOnly, pose, 90_000);
    // 隠れている候補が範囲の計算に含まれていれば、2候補の結果は1候補だけの結果と異なるはず。
    // 一致する＝見えていない候補は無視されている。
    expect(boundsBoth).toEqual(boundsVisibleOnly);
  });

  it("falls back to using all candidates if (unusually) none are visible, instead of producing an empty box", () => {
    const pose: Pose = { yaw: 0, pitch: 0, roll: 0, scale: 1 };
    const behindCenter: Vector3 = [0, 0, -1];
    expect(facing(behindCenter, pose)).toBeLessThan(0);
    const split = splitStage2(1280, 720);
    const trial: Search2Trial = {
      latitudeDeg: 20, speedMultiplier: 1, frequency: 3, startPose: pose, correctSlot: 0,
      candidates: [makeCandidate(behindCenter, 0)],
    };
    const bounds = computeCandidateLayerBounds(split, 1, trial, pose, 90_000);
    expect(bounds.boxWidth).toBeGreaterThan(0);
    expect(bounds.boxHeight).toBeGreaterThan(0);
  });

  it("uses the full-resolution budget (Infinity) for the 'stopped' sharp layer, matching device pixels 1:1", () => {
    const trial = buildTrial();
    const split = splitStage2(1280, 720);
    const bounds = computeCandidateLayerBounds(split, 1, trial, trial.startPose, Infinity);
    expect(bounds.scaleFactor).toBe(1);
    expect(bounds.canvasWidth).toBe(bounds.boxWidth);
    expect(bounds.canvasHeight).toBe(bounds.boxHeight);
  });
});
