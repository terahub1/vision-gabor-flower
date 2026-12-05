export const CARD_WIDTH_CM = 8.56;
export const CARD_HEIGHT_CM = 5.398;

function positive(value: number): number {
  if (!Number.isFinite(value) || value <= 0) throw new Error("大きさと距離を正しく入力してください。");
  return value;
}

/** CSS pixels, not backing-store pixels: devicePixelRatio is applied only by the renderer. */
export function calibrateCard(cardWidthCssPx: number): number {
  return positive(cardWidthCssPx) / CARD_WIDTH_CM;
}

export function visualAngleDegrees(sizeCm: number, viewingDistanceCm: number): number {
  return 2 * Math.atan(positive(sizeCm) / (2 * positive(viewingDistanceCm))) * 180 / Math.PI;
}

/** The small-angle cpd conversion specified in design C-1; not a laboratory calibration. */
export function wavelengthCssPx(cpd: number, pxPerCm: number, viewingDistanceCm: number): number {
  return positive(pxPerCm) * positive(viewingDistanceCm) * Math.PI / 180 / positive(cpd);
}

export function cpdFromWavelength(lambdaCssPx: number, pxPerCm: number, viewingDistanceCm: number): number {
  return positive(pxPerCm) * positive(viewingDistanceCm) * Math.PI / 180 / positive(lambdaCssPx);
}
