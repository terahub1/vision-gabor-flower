export interface TunnelDecorationParams {
  centerX: number;
  centerY: number;
  /** 装飾を描く外側の限界(px)。通常はcanvasの対角線の半分程度。 */
  outerRadiusPx: number;
  /** 「奥行き」スライダー。1.0が標準の透視投影(反比例)。大きいほど中心付近の圧縮が強くなる。 */
  depthPower: number;
  /**
   * レイヤーB専用の速度(z単位/秒)。レイヤーA(RecedingMotionRenderer)の
   * speedPxPerSecとは単位・管理場所とも完全に別。このファイル内でのみ定義・使用する。
   */
  speedBUnitsPerSec: number;
  /** 市松模様の分割数（角度方向）。時間で変化させない＝回転させない。 */
  sectorCount: number;
}

/** z空間での手前側の基準値(相対単位)。1に固定し、r = outerRadiusPx / z^depthPower がz=Z_NEARでouterRadiusPxに一致するようにする。 */
export const LAYER_B_Z_NEAR = 1;
const Z_NEAR = LAYER_B_Z_NEAR;
/** 奥行きスライス数の目安（40〜60本、セクション1-2）。実際に描かれる本数はMIN_RING_RADIUS_PXの足切りでこれより少なくなってよい。 */
export const LAYER_B_RING_COUNT = 50;
const RING_COUNT = LAYER_B_RING_COUNT;
/** z空間でのリング間隔。1に固定すると z の範囲は ちょうど RING_COUNT になる。 */
const RING_SPACING = 1;
const Z_RANGE = RING_COUNT * RING_SPACING;
/** 中心付近でこの実ピクセル未満になるリングは描かない（過密によるモアレ・ちらつき対策、セクション1-2/5）。 */
export const LAYER_B_MIN_RING_RADIUS_PX = 3;
const MIN_RING_RADIUS_PX = LAYER_B_MIN_RING_RADIUS_PX;
/** depthPowerのハードリミット（セクション5：UI側のWARP_SETTING_RANGESより広く安全側に固定する二重の歯止め）。 */
export const LAYER_B_MIN_DEPTH_POWER = 0.5;
export const LAYER_B_MAX_DEPTH_POWER = 2;
const MIN_DEPTH_POWER = LAYER_B_MIN_DEPTH_POWER;
const MAX_DEPTH_POWER = LAYER_B_MAX_DEPTH_POWER;

/**
 * レイヤーB専用の基準速度(z単位/秒、speedScale=1のとき)。
 * レイヤーAの時間周波数(STUDY_TEMPORAL_FREQUENCY_HZ, 2.5Hz)とは独立に、同じ「3Hz未満」の
 * 安全側の考え方だけを踏襲して選んだ値。warpMissionCalibration.tsやRecedingMotionRenderer.tsの
 * 値・定数はここから一切参照しない（レイヤーAとレイヤーBの速度を完全に分離するため）。
 *
 * この一定値により、z空間の格子間隔(RING_SPACING=1)・格子上の移動速度が場所によらず一定なので、
 * 画面上のどの半径で見ても「市松模様が入れ替わる頻度」はdepthPower・ringCountによらず常に
 * この値(Hz)に等しくなる。中心付近が密集して見えるのは空間的な圧縮(モアレ対策はMIN_RING_RADIUS_PX側)
 * であり、時間的なちらつき頻度が中心で増えるわけではない。
 */
const STANDARD_SPEED_B_UNITS_PER_SEC = 2.5;

export function speedBUnitsPerSec(speedScale: number): number {
  return STANDARD_SPEED_B_UNITS_PER_SEC * speedScale;
}

function wrapTwoStage(value: number, range: number): number {
  return ((value % range) + range) % range;
}

function clampDepthPower(depthPower: number): number {
  return Math.min(MAX_DEPTH_POWER, Math.max(MIN_DEPTH_POWER, depthPower));
}

/**
 * リングindex kの現在の画面上半径(px)を、状態を持たない時間の関数として返す。
 * z_k(t)はzNear以上の値を周期的に(モジュロで)進み続け、r=outerRadiusPx/z^depthPowerの
 * 反比例(透視投影)でrに変換する。receding方向を保証するため、zはtとともに単調増加するよう
 * 符号を選んでいる（z増加=奥へ進む=画面上のrは縮む=中心へ吸い込まれるように見える）。
 */
export function layerBRingRadiusPx(
  ringIndex: number,
  elapsedMs: number,
  params: Pick<TunnelDecorationParams, "outerRadiusPx" | "depthPower" | "speedBUnitsPerSec">,
): number {
  const depthPower = clampDepthPower(params.depthPower);
  const elapsedSec = elapsedMs / 1000;
  const raw = ringIndex * RING_SPACING + params.speedBUnitsPerSec * elapsedSec;
  const z = Z_NEAR + wrapTwoStage(raw, Z_RANGE);
  return params.outerRadiusPx / Math.pow(z, depthPower);
}

/**
 * レイヤーB（装飾）：中心パッチ(レイヤーA)の外側を埋める、白黒市松模様のトンネル壁。
 *
 * 重要な制約：
 * 1. 速度(speedBUnitsPerSec)・奥行き圧縮(depthPower)は、レイヤーAのパラメータ・定数を
 *    一切参照せず、このファイル内だけで完結する。呼び出し側もレイヤーAのspeedPxPerSecを
 *    ここへ渡してはならない。
 * 2. 角度方向の区切り(sector)は時間で回転させない。回転する渦は禁止のため、
 *    動くのは半径方向（中心へ収縮していく方向）だけにする。
 *
 * 呼び出し側は、このレイヤーを先に描き、その上からRecedingMotionRenderer(レイヤーA)を
 * 重ねて描くこと。レイヤーAが自分の中心パッチ範囲を背景色でクリアして描画するため、
 * レイヤーBの中心付近(足切りで描かれない領域を含む)は自然に隠れる。
 */
export class TunnelDecorationRenderer {
  private readonly context: CanvasRenderingContext2D;

  constructor(canvas: HTMLCanvasElement) {
    const context = canvas.getContext("2d");
    if (!context) throw new Error("このブラウザではCanvas 2Dを利用できません。");
    this.context = context;
  }

  render(elapsedMs: number, params: TunnelDecorationParams): void {
    const ctx = this.context;
    const { centerX, centerY, outerRadiusPx, sectorCount } = params;
    if (sectorCount <= 0 || outerRadiusPx <= 0) return;
    const angleStep = (Math.PI * 2) / sectorCount;

    const radii = new Array<number>(RING_COUNT);
    for (let i = 0; i < RING_COUNT; i++) radii[i] = layerBRingRadiusPx(i, elapsedMs, params);
    const order = radii.map((_, i) => i).sort((a, b) => radii[b] - radii[a]);

    for (let k = 0; k < order.length; k++) {
      const ringIndex = order[k];
      const outer = Math.min(outerRadiusPx, radii[ringIndex]);
      if (outer < MIN_RING_RADIUS_PX) break; // 以降はソート済みなのですべてより小さい＝足切り
      const nextIndex = order[k + 1];
      const inner = nextIndex !== undefined ? Math.max(0, radii[nextIndex]) : 0;
      for (let sector = 0; sector < sectorCount; sector++) {
        const isLight = (ringIndex + sector) % 2 === 0;
        const angleStart = sector * angleStep;
        const angleEnd = angleStart + angleStep;
        ctx.beginPath();
        ctx.arc(centerX, centerY, Math.max(outer, 0.01), angleStart, angleEnd, false);
        ctx.arc(centerX, centerY, inner, angleEnd, angleStart, true);
        ctx.closePath();
        ctx.fillStyle = isLight ? "#e8e8ec" : "#111318";
        ctx.fill();
      }
    }

    // ビネット（セクション2-3）：中心をやや明るく、外周をやや暗くする放射グラデーション。
    // 画像アセットは使わず、Canvas 2Dのグラデーションのみで表現する。
    ctx.save();
    ctx.beginPath();
    ctx.arc(centerX, centerY, outerRadiusPx, 0, Math.PI * 2);
    ctx.clip();
    const vignette = ctx.createRadialGradient(centerX, centerY, 0, centerX, centerY, outerRadiusPx);
    vignette.addColorStop(0, "rgba(255,255,255,0.08)");
    vignette.addColorStop(0.55, "rgba(0,0,0,0)");
    vignette.addColorStop(1, "rgba(0,0,0,0.35)");
    ctx.fillStyle = vignette;
    ctx.fillRect(centerX - outerRadiusPx, centerY - outerRadiusPx, outerRadiusPx * 2, outerRadiusPx * 2);
    ctx.restore();
  }
}
