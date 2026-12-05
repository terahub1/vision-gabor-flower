export type MotionDirection = "receding" | "looming";

export interface RecedingMotionParams {
  /** Phase 1のデフォルトは"receding"固定。"looming"は将来の比較用に型として残すのみ。 */
  direction: MotionDirection;
  centerX: number;
  centerY: number;
  /** 中心パッチの半径(px)。Tier 1: 画面全体ではなく中央の限定領域のみに使う。 */
  stimulusRadiusPx: number;
  /** リング1本分の間隔(px)。Tagoh et al. (2022)のλ=0.2°相当を画面サイズに応じて近似したもの。 */
  wavelengthPx: number;
  /** 収縮/拡大の速さ(px/秒)。 */
  speedPxPerSec: number;
  /** 0..1。1に近いほど白黒に近い高コントラスト。 */
  contrast: number;
  backgroundColor?: string;
}

const DEFAULT_BACKGROUND = "#0b0c10";
/** 無効なパラメータ(波長0など)で無限ループしないための安全弁。 */
const MAX_RINGS = 500;

/**
 * ring番号kの外周半径(px)を時刻elapsedMsの関数として返す純粋関数。
 * Canvasなしでテストでき、収縮(receding)方向が正しく実装されているかを直接検証できる。
 *
 * Tagoh et al. (2022)の定義：receding(収縮)アダプター＝要素が中心に向かって縮んでいく方向。
 * この関数は、direction="receding"のとき時間経過とともに各リングの半径が単調に縮み、
 * 中心へ吸い込まれるように見えることを保証する（direction="looming"では符号を反転する）。
 */
export function ringOuterRadiusPx(
  ringIndex: number,
  elapsedMs: number,
  params: Pick<RecedingMotionParams, "direction" | "stimulusRadiusPx" | "wavelengthPx" | "speedPxPerSec">,
): number {
  const { direction, stimulusRadiusPx, wavelengthPx, speedPxPerSec } = params;
  const travelledPx = (speedPxPerSec * elapsedMs) / 1000;
  const phasePx = direction === "receding" ? travelledPx : -travelledPx;
  const wrapped = ((phasePx % wavelengthPx) + wavelengthPx) % wavelengthPx;
  return stimulusRadiusPx - wrapped - ringIndex * wavelengthPx;
}

function contrastColors(contrast: number): [light: string, dark: string] {
  const c = Math.min(1, Math.max(0, contrast));
  const light = Math.round(128 + 127 * c);
  const dark = Math.round(128 - 128 * c);
  return [`rgb(${light},${light},${light})`, `rgb(${dark},${dark},${dark})`];
}

/**
 * レイヤーA（研究用運動刺激）専用の描画クラス。
 * 装飾は一切含まない：中心パッチ内の同心円状リングのみを、パラメータどおりに描く。
 * 見た目の演出（色・テーマ）を足したくなったら、このクラスではなく装飾レイヤー側で行うこと。
 */
export class RecedingMotionRenderer {
  private readonly context: CanvasRenderingContext2D;

  constructor(canvas: HTMLCanvasElement) {
    const context = canvas.getContext("2d");
    if (!context) throw new Error("このブラウザではCanvas 2Dを利用できません。");
    this.context = context;
  }

  render(elapsedMs: number, params: RecedingMotionParams): void {
    const ctx = this.context;
    const { centerX, centerY, stimulusRadiusPx, contrast } = params;
    const [light, dark] = contrastColors(contrast);

    ctx.save();
    ctx.beginPath();
    ctx.arc(centerX, centerY, Math.max(0, stimulusRadiusPx), 0, Math.PI * 2);
    ctx.clip();
    ctx.fillStyle = params.backgroundColor ?? DEFAULT_BACKGROUND;
    ctx.fillRect(
      centerX - stimulusRadiusPx,
      centerY - stimulusRadiusPx,
      stimulusRadiusPx * 2,
      stimulusRadiusPx * 2,
    );

    let ringIndex = 0;
    let radius = ringOuterRadiusPx(ringIndex, elapsedMs, params);
    while (radius > 0 && ringIndex < MAX_RINGS) {
      ctx.beginPath();
      ctx.arc(centerX, centerY, radius, 0, Math.PI * 2);
      ctx.fillStyle = ringIndex % 2 === 0 ? light : dark;
      ctx.fill();
      ringIndex += 1;
      radius = ringOuterRadiusPx(ringIndex, elapsedMs, params);
    }
    ctx.restore();
  }
}
