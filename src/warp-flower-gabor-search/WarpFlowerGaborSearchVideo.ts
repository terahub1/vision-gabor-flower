/**
 * 「ワープ × Flower × GABOR探し」動画モード用の、DOMに依存しない定数と純粋関数。
 * 自動プレイの中身（まちがえる問題の選び方・なぞる速さの制御）はここに集め、
 * 実際のDOM操作（なぞる・タップ・指の印の表示）は`FlowerGaborSearch2Stage.ts`側で行う。
 */
import { ROUND_COUNT } from "./WarpFlowerGaborSearchConstants";

/** 見わたす（0.8〜1.5秒）。何もしないで自動回転を見るだけの間。 */
export const VIDEO_LOOK_AROUND_MIN_S = 0.8;
export const VIDEO_LOOK_AROUND_MAX_S = 1.5;
/** なぞって見回す（1.0〜1.8秒）。ランダムな向きに一定の速さでなぞる間。 */
export const VIDEO_DRAG_AROUND_MIN_S = 1.0;
export const VIDEO_DRAG_AROUND_MAX_S = 1.8;
/** 指をはなしてから少し待つ（0.4〜0.9秒）。 */
export const VIDEO_RELEASE_WAIT_MIN_S = 0.4;
export const VIDEO_RELEASE_WAIT_MAX_S = 0.9;
/** なぞる速さの上限（毎秒15°＝`DRAG_DEG_PER_CSS_PX`＝1°/pxなので、毎秒15pxのなぞりに相当）。 */
export const VIDEO_DRAG_MAX_DEG_PER_S = 15;
/** 速さを上げ下げするのにかける時間。急に速くしない。 */
export const VIDEO_DRAG_RAMP_S = 0.3;
/** ねらう候補がこの角度以内に入ったら、正面へ回す動きを止める。 */
export const VIDEO_FOCUS_TOLERANCE_DEG = 10;
/** 正面へ回す動きの打ち切り時間。 */
export const VIDEO_FOCUS_MAX_S = 6;
/** タップのやり直しをふくめた最大の試行回数（初回＋2回のやり直し）。 */
export const VIDEO_MAX_AIM_ATTEMPTS = 3;
/** 指の印：直径・不透明度・出し入れにかける時間。 */
export const VIDEO_FINGER_DIAMETER_CSS_PX = 28;
export const VIDEO_FINGER_OPACITY = 0.55;
export const VIDEO_FINGER_FADE_S = 0.2;
/** タップの印：広がる前後の直径と、消えるまでの時間。 */
export const VIDEO_TAP_MARK_START_DIAMETER_CSS_PX = 24;
export const VIDEO_TAP_MARK_END_DIAMETER_CSS_PX = 48;
export const VIDEO_TAP_MARK_DURATION_S = 0.4;

export function randomInRange(min: number, max: number, random: () => number = Math.random): number {
  return min + random() * (max - min);
}

/**
 * 「はじめる」を押したときに1回だけ呼ぶ。まちがえる数を0・1・2から同じ確率で選び、
 * 1〜10問目のうち重ならないその数だけをランダムに選ぶ（昇順で返す）。
 */
export function pickMistakeRounds(random: () => number = Math.random): number[] {
  const mistakeCount = Math.floor(random() * 3); // 0, 1, 2 が同じ確率
  const pool = Array.from({ length: ROUND_COUNT }, (_, index) => index + 1);
  for (let i = pool.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return pool.slice(0, mistakeCount).sort((a, b) => a - b);
}

export interface VideoCandidateFacing { readonly index: number; readonly facingDeg: number; readonly selectable: boolean; }

/**
 * まちがえる問題で選ぶ候補：正解以外のselectableな候補のうち、正面に近い(facingDegが小さい)
 * ものから3つの中からランダムに1つ選ぶ。選べる候補が無ければ、正解以外のselectableな候補
 * （無ければ正解以外のどれか）にフォールバックする。
 */
export function pickWrongCandidate(
  candidates: readonly VideoCandidateFacing[], correctIndex: number, random: () => number = Math.random,
): number {
  const pool = candidates
    .filter((c) => c.index !== correctIndex && c.selectable)
    .sort((a, b) => a.facingDeg - b.facingDeg)
    .slice(0, 3);
  if (pool.length > 0) return pool[Math.floor(random() * pool.length)].index;
  const fallback = candidates.find((c) => c.index !== correctIndex && c.selectable)
    ?? candidates.find((c) => c.index !== correctIndex);
  return fallback ? fallback.index : correctIndex;
}

export interface VideoDragStepResult { readonly dx: number; readonly dy: number; readonly speed: number; }

/**
 * ねらう候補の画面上のずれ(`targetOffsetDeg`、度単位。1px=1°の`DRAG_DEG_PER_CSS_PX`と同じ尺度)から、
 * このフレームでなぞる量(dx, dy)と、新しい速さを決める。速さは`VIDEO_DRAG_MAX_DEG_PER_S`を上限に、
 * `VIDEO_DRAG_RAMP_S`かけて上げ下げする（急に速くしない）。ずれが無くなれば速さも0へ落ちる。
 */
export function nextDragStep(targetOffsetDeg: { x: number; y: number }, currentSpeedDegPerS: number, dt: number): VideoDragStepResult {
  const distance = Math.hypot(targetOffsetDeg.x, targetOffsetDeg.y);
  const desiredSpeed = distance > 1e-6 ? VIDEO_DRAG_MAX_DEG_PER_S : 0;
  const rampRate = VIDEO_DRAG_MAX_DEG_PER_S / VIDEO_DRAG_RAMP_S;
  let speed = currentSpeedDegPerS;
  if (speed < desiredSpeed) speed = Math.min(desiredSpeed, speed + rampRate * dt);
  else if (speed > desiredSpeed) speed = Math.max(desiredSpeed, speed - rampRate * dt);
  if (distance <= 1e-6) return { dx: 0, dy: 0, speed };
  const stepDeg = Math.min(speed * dt, distance);
  const unitX = targetOffsetDeg.x / distance;
  const unitY = targetOffsetDeg.y / distance;
  return { dx: unitX * stepDeg, dy: unitY * stepDeg, speed };
}
