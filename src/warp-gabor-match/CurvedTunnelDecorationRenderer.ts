/**
 * 「ガボールを探せ！」専用の曲がったトンネル（Layer B新テーマ）。
 * `src/warp-mission/TunnelDecorationRenderer.ts`（直進トンネル）の設計思想
 * （depthPowerによる非線形圧縮、speedBによるLayer Aとの速度分離、MIN_RING_RADIUS_PXによる
 * モアレ対策、sectorCountによる市松模様）をすべて踏襲した上で、リングごとに中心座標へ
 * 深度依存のオフセットを加えることで「緩やかに曲がって奥へ続く」見た目を作る新規ファイル。
 *
 * 既存の直進トンネル(`TunnelDecorationRenderer.ts`)・Layer A(`RecedingMotionRenderer.ts`)は
 * 一切importしない・変更しない。Layer Aの座標計算にはこのファイルの値を一切渡さないこと。
 */

/**
 * 奥行きの進行方向（depth-rotation実装依頼書：研究上の定義）。
 * CONTRACTING = 模様が外側から中心へ収縮する = receding（奥へ進む、既定）。
 * EXPANDING   = 模様が中心から外側へ拡大する = looming（手前へ迫る）。
 * 「forward/backward」等の曖昧な表現は避け、画面上の運動そのものが分かるこの2値のみを内部表現とする。
 */
export type TunnelDepthDirection = "CONTRACTING" | "EXPANDING";

/** トンネル模様の回転方向。奥行き方向(TunnelDepthDirection)とは完全に独立したパラメータ。 */
export type TunnelRotationDirection = "left" | "right";

/** UIの「奥へ進む／手前へ迫る」表示と、研究文脈のreceding/loomingを対応付ける。 */
export function depthDirectionToResearchTerm(direction: TunnelDepthDirection): "receding" | "looming" {
  return direction === "CONTRACTING" ? "receding" : "looming";
}

export interface CurvedTunnelDecorationParams {
  centerX: number;
  centerY: number;
  /** 装飾を描く外側の限界(px)。通常はcanvasの対角線の半分程度。 */
  outerRadiusPx: number;
  /** 1.0が標準の透視投影(反比例)。大きいほど中心付近の圧縮が強くなる。 */
  depthPower: number;
  /** Layer B専用の速度(z単位/秒)。Layer Aのspeedとは単位・管理場所とも完全に別。 */
  speedBUnitsPerSec: number;
  /** 市松模様の分割数（角度方向）。 */
  sectorCount: number;
  /**
   * 「曲がり具合」調整用（revision1セクション2）。1.0が標準の曲がり量、0で直進トンネルと
   * 同じ(オフセットなし)になる。省略時は1.0扱い。MIN/MAX_CURVE_AMPLITUDE_SCALEでクランプする。
   */
  curveAmplitudeScale?: number;
  /** 奥行きの進行方向。省略時は既存標準どおりCONTRACTING(receding)。 */
  depthDirection?: TunnelDepthDirection;
  /** 模様全体の回転方向。省略時は既定のleft。 */
  rotationDirection?: TunnelRotationDirection;
  /**
   * trueの場合、回転を完全に停止する(奥行き・速度は従来どおりREDUCED_MOTION_SPEED_SCALEで
   * 呼び出し側が縮小する方式を踏襲するが、回転だけは`UfoEscapeBackgroundRenderer`と同じ
   * 「reduced-motion環境では回転を自動的にOFFにする」安全側の扱いにする)。省略時はfalse。
   */
  reducedMotion?: boolean;
}

const Z_NEAR = 1;
const RING_COUNT = 50;
const RING_SPACING = 1;
const Z_RANGE = RING_COUNT * RING_SPACING;
const MIN_RING_RADIUS_PX = 3;
const MIN_DEPTH_POWER = 0.5;
const MAX_DEPTH_POWER = 2;
/** 「曲がり具合」スライダーのハードリミット（0=まっすぐ、上限は極端な変形を避ける安全側の値）。 */
export const MIN_CURVE_AMPLITUDE_SCALE = 0;
export const MAX_CURVE_AMPLITUDE_SCALE = 1.6;

/** このモードには速度スライダーを設けないため(実装依頼書セクション6)、固定の基準速度を直接使う。3Hz未満の安全側の考え方はwarp-missionと同じだが、値・定数とも完全に独立させる。 */
export const CURVED_TUNNEL_SPEED_B_UNITS_PER_SEC = 2.5;

/** 手前のリングほど中心が大きくずれ、奥のリングほど0へ収束する量。outerRadiusPxに対する比率で管理する。 */
const CURVE_AMPLITUDE_X_RATIO = 0.22;
const CURVE_AMPLITUDE_Y_RATIO = 0.1;

/**
 * 回転速度の絶対上限(度/秒)。`UfoEscapeBackgroundRenderer.ts`と同じ「安全要件：回転速度に
 * 明確な上限を設け、コード上のハードリミットとして実装する」を踏襲する（値・定数は独立して複製し、
 * あちらをimportしない）。
 */
export const CURVED_TUNNEL_ROTATION_MAX_DEG_PER_SEC = 8;
/** 「左／右」の2択のみで速さの調整UIは設けない(実装依頼書)ため、固定の基準速度を直接使う。 */
const CURVED_TUNNEL_ROTATION_DEG_PER_SEC = 6;

function wrapTwoStage(value: number, range: number): number {
  return ((value % range) + range) % range;
}

function clampDepthPower(depthPower: number): number {
  return Math.min(MAX_DEPTH_POWER, Math.max(MIN_DEPTH_POWER, depthPower));
}

function clampCurveAmplitudeScale(curveAmplitudeScale: number | undefined): number {
  return Math.min(MAX_CURVE_AMPLITUDE_SCALE, Math.max(MIN_CURVE_AMPLITUDE_SCALE, curveAmplitudeScale ?? 1));
}

/** 0→0, 1→1、両端で傾き0の滑らかな緩和曲線(smoothstep)。tは[0,1]にクランプしてから評価する。 */
function smoothstep(t: number): number {
  const clamped = Math.min(1, Math.max(0, t));
  return clamped * clamped * (3 - 2 * clamped);
}

/**
 * リングindex kの現在の深度z(相対単位、Z_NEAR以上)。状態を持たない時間の関数。
 *
 * CONTRACTING(既定・receding)ではzを単調増加させる(直進トンネルTunnelDecorationRenderer.tsと
 * 同じ符号)。EXPANDING(looming)はzを単調減少させることで、curvedTunnelRingRadiusPxの
 * 反比例(outerRadiusPx/z^depthPower)がそのまま逆向き(中心から外側へ拡大)になる。
 * t=0では符号によらずraw=ringIndexで一致するため、方向を切り替えても初期レイアウトは変化しない。
 * wrapTwoStageは負値も正しく[0,Z_RANGE)へ畳み込むため、リングの生成・消滅・密度は
 * どちらの方向でも対称に振る舞う（新しいリングは常に「一番奥(EXPANDING)」または
 * 「一番手前(CONTRACTING)」でラップして再出現し、突然中間位置に出現することはない）。
 */
function ringDepthZ(
  ringIndex: number,
  elapsedMs: number,
  params: Pick<CurvedTunnelDecorationParams, "speedBUnitsPerSec" | "depthDirection">,
): number {
  const elapsedSec = elapsedMs / 1000;
  const sign = (params.depthDirection ?? "CONTRACTING") === "CONTRACTING" ? 1 : -1;
  const raw = ringIndex * RING_SPACING + sign * params.speedBUnitsPerSec * elapsedSec;
  return Z_NEAR + wrapTwoStage(raw, Z_RANGE);
}

/** リングindex kの現在の画面上半径(px)。直進トンネルのlayerBRingRadiusPxと同じ式。 */
export function curvedTunnelRingRadiusPx(
  ringIndex: number,
  elapsedMs: number,
  params: Pick<CurvedTunnelDecorationParams, "outerRadiusPx" | "depthPower" | "speedBUnitsPerSec" | "depthDirection">,
): number {
  const depthPower = clampDepthPower(params.depthPower);
  const z = ringDepthZ(ringIndex, elapsedMs, params);
  return params.outerRadiusPx / Math.pow(z, depthPower);
}

/**
 * 模様全体(市松模様のセクター境界)の回転角(ラジアン)。状態を持たない時間の単調関数で、
 * 常に同じ向きへ増え続けるだけなので急激な方向反転は構造的に発生しない
 * (`UfoEscapeBackgroundRenderer.ufoBackgroundRotationAngleRad`と同じ設計方針)。
 * 画面座標系(y下向き)でangleが正方向に増えるとcosは右→下→左→上と時計回りに見えるため、
 * rotationDirection="right"(時計回り)を+、"left"(反時計回り、既定)を-に対応させる。
 */
export function curvedTunnelRotationAngleRad(
  elapsedMs: number,
  rotationDirection: TunnelRotationDirection,
  reducedMotion: boolean,
): number {
  if (reducedMotion) return 0;
  const degPerSec = Math.min(CURVED_TUNNEL_ROTATION_DEG_PER_SEC, CURVED_TUNNEL_ROTATION_MAX_DEG_PER_SEC);
  const sign = rotationDirection === "right" ? 1 : -1;
  return sign * (Math.max(0, elapsedMs) / 1000) * degPerSec * (Math.PI / 180);
}

/**
 * リングindex kの中心オフセット(px)。normalizedDepthが1(最も奥＝固視点位置)のとき
 * 必ず{x:0,y:0}になり、0(最も手前)のとき最大になる。Layer A(固視点・収縮刺激)の
 * 座標計算はこの関数を一切参照しない。
 */
export function curvedTunnelCenterOffset(
  ringIndex: number,
  elapsedMs: number,
  params: Pick<CurvedTunnelDecorationParams, "outerRadiusPx" | "speedBUnitsPerSec" | "curveAmplitudeScale" | "depthDirection">,
): { x: number; y: number } {
  const z = ringDepthZ(ringIndex, elapsedMs, params);
  const normalizedDepth = (z - Z_NEAR) / Z_RANGE; // 0(手前) 〜 1未満(奥)
  const shape = smoothstep(1 - normalizedDepth); // 手前=1・奥=0
  const amplitudeScale = clampCurveAmplitudeScale(params.curveAmplitudeScale);
  return {
    x: params.outerRadiusPx * CURVE_AMPLITUDE_X_RATIO * amplitudeScale * shape,
    y: params.outerRadiusPx * CURVE_AMPLITUDE_Y_RATIO * amplitudeScale * shape,
  };
}

/**
 * レイヤーB（装飾）：曲がって奥へ続く白黒市松模様のトンネル壁。
 * 描画の基本構造は直進トンネルと同一（リングをz降順にソートし、隣接リング間を
 * 帯状に塗る）だが、各弧の中心をリングごとのcurvedTunnelCenterOffsetだけずらすことで、
 * 帯の輪郭が緩やかに曲がって見えるようにする。セクターの角度全体は
 * curvedTunnelRotationAngleRadの回転角だけ一律にずらして描く(奥行きの進行度とは
 * 別の状態値であり、互いに影響しない)。
 */
export class CurvedTunnelDecorationRenderer {
  private readonly context: CanvasRenderingContext2D;

  constructor(canvas: HTMLCanvasElement) {
    const context = canvas.getContext("2d");
    if (!context) throw new Error("このブラウザではCanvas 2Dを利用できません。");
    this.context = context;
  }

  render(elapsedMs: number, params: CurvedTunnelDecorationParams): void {
    const ctx = this.context;
    const { centerX, centerY, outerRadiusPx, sectorCount } = params;
    if (sectorCount <= 0 || outerRadiusPx <= 0) return;
    const angleStep = (Math.PI * 2) / sectorCount;
    const rotationRad = curvedTunnelRotationAngleRad(
      elapsedMs, params.rotationDirection ?? "left", params.reducedMotion ?? false,
    );

    const radii = new Array<number>(RING_COUNT);
    const offsets = new Array<{ x: number; y: number }>(RING_COUNT);
    for (let i = 0; i < RING_COUNT; i++) {
      radii[i] = curvedTunnelRingRadiusPx(i, elapsedMs, params);
      offsets[i] = curvedTunnelCenterOffset(i, elapsedMs, params);
    }
    const order = radii.map((_, i) => i).sort((a, b) => radii[b] - radii[a]);

    for (let k = 0; k < order.length; k++) {
      const ringIndex = order[k];
      const outer = Math.min(outerRadiusPx, radii[ringIndex]);
      if (outer < MIN_RING_RADIUS_PX) break; // 以降はソート済みなのですべてより小さい＝足切り
      const nextIndex = order[k + 1];
      const inner = nextIndex !== undefined ? Math.max(0, radii[nextIndex]) : 0;
      const outerOffset = offsets[ringIndex];
      const innerOffset = nextIndex !== undefined ? offsets[nextIndex] : outerOffset;
      for (let sector = 0; sector < sectorCount; sector++) {
        const isLight = (ringIndex + sector) % 2 === 0;
        const angleStart = sector * angleStep + rotationRad;
        const angleEnd = angleStart + angleStep;
        ctx.beginPath();
        ctx.arc(centerX + outerOffset.x, centerY + outerOffset.y, Math.max(outer, 0.01), angleStart, angleEnd, false);
        ctx.arc(centerX + innerOffset.x, centerY + innerOffset.y, inner, angleEnd, angleStart, true);
        ctx.closePath();
        ctx.fillStyle = isLight ? "#e8e8ec" : "#111318";
        ctx.fill();
      }
    }

    // ビネットは真の中心(centerX,centerY)に固定する(Layer A・固視点の位置と一致させるため、曲げない)。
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
