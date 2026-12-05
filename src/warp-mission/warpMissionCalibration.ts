import { wavelengthCssPx } from "../gabor/GaborCalibration";

export interface ScreenCalibration {
  pxPerCm: number;
  viewingDistanceCm: number;
}

/**
 * 視角(度)1度あたりのCSS px数。
 * wavelengthCssPx(1, ...)＝「1サイクル/度」の波長＝ちょうど1度分のpxと等しいことを利用しており、
 * GaborCalibration.tsを編集せずに視角→px変換を1箇所に集約している（Step1調査で確認した既存の
 * カード基準キャリブレーション方式と統一する、という判断に基づく）。
 */
export function pxPerDegree(calibration: ScreenCalibration): number {
  return wavelengthCssPx(1, calibration.pxPerCm, calibration.viewingDistanceCm);
}

export function degreesToPx(degrees: number, calibration: ScreenCalibration): number {
  return degrees * pxPerDegree(calibration);
}

/** Tagoh et al. (2022)の生値（度）。研究刺激の"密度・時間周波数の比率"の基準として使う。 */
export const STUDY_DEGREES = {
  stimulusRadiusDeg: 1.24,
  wavelengthDeg: 0.2,
  speedDegPerSec: 0.5,
} as const;

/** 論文の速度/波長比＝時間周波数(cycle/sec)。3Hz未満の安全要件を満たす値として保持する。 */
export const STUDY_TEMPORAL_FREQUENCY_HZ = STUDY_DEGREES.speedDegPerSec / STUDY_DEGREES.wavelengthDeg;

/**
 * 中心パッチの半径(px)を決める。
 * 実測キャリブレーションでの生の視角換算値は端末によっては極小になり得るため、
 * 「画面の短辺の20〜30%程度の直径に収まる範囲でpx変換する」という実装依頼の指示に従い、
 * その帯域にクランプする。Gaborパッチ自体（測定用刺激）はこの関数を使わず、通常どおり
 * 厳密な視角換算のみを用いること。
 */
export function stimulusRadiusPx(calibration: ScreenCalibration, shortSidePx: number): number {
  const raw = degreesToPx(STUDY_DEGREES.stimulusRadiusDeg, calibration);
  const min = shortSidePx * 0.2;
  const max = shortSidePx * 0.3;
  return Math.min(max, Math.max(min, raw));
}

const RADIUS_TO_WAVELENGTH_RATIO = STUDY_DEGREES.stimulusRadiusDeg / STUDY_DEGREES.wavelengthDeg;

/** リング本数(半径/波長の比)は論文の値を保つ。絶対サイズはstimulusRadiusPxに従って決まる。 */
export function wavelengthPxFromRadius(radiusPx: number): number {
  return radiusPx / RADIUS_TO_WAVELENGTH_RATIO;
}

/** 速度は論文の時間周波数(2.5Hz)を保つ形で波長から逆算する（3Hz未満の安全要件を満たす）。 */
export function speedPxPerSecFromWavelength(wavelengthPx: number): number {
  return wavelengthPx * STUDY_TEMPORAL_FREQUENCY_HZ;
}
