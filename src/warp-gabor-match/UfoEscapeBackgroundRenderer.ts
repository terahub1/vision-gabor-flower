import {
  LAYER_B_RING_COUNT, layerBRingRadiusPx, speedBUnitsPerSec as tunnelDepthSpeedBUnitsPerSec,
} from "../warp-mission/TunnelDecorationRenderer";

/**
 * UFO逃走シーン（revision2）専用の背景A（ネオントンネル）・背景B（スターフィールド）。
 *
 * revision3での限定的な例外：この2つの背景に限り、「回転・渦の演出は禁止」というこれまでの
 * 方針を上書きし、緩やかな回転を許可する（`phase-warp-gabor-match-ufo-escape-revision3-
 * implementation-prompt.md`）。Layer A（`RecedingMotionRenderer`、研究参考の収縮刺激）・
 * 既存の遺跡/宇宙ワープ/ワープミッション/Gabor探索の各背景には一切影響しない、完全に独立した
 * 新規ファイルとして実装する。`TunnelDecorationRenderer.ts`からは奥行き幾何(`layerBRingRadiusPx`)
 * のみを読み取り専用で再利用し、そのファイル自体は変更しない（既存仕様＝非回転のまま維持）。
 */

export type UfoBackgroundKind = "tunnel" | "starfield";
export type UfoBackgroundRotationLevel = "off" | "weak" | "standard";

export const UFO_BACKGROUND_ROTATION_LEVELS: readonly UfoBackgroundRotationLevel[] = ["off", "weak", "standard"];

export function pickUfoBackgroundKind(random: () => number = Math.random): UfoBackgroundKind {
  return random() < 0.5 ? "tunnel" : "starfield";
}

/**
 * 回転速度の絶対上限(度/秒)。安全要件「回転速度に明確な上限を設けること（コード上のハード
 * リミットとして実装し、設定によっても超えられないようにする）」に対応する。
 * `standard`(最速の設定値)がちょうどこの上限に一致し、`ufoBackgroundRotationAngleRad`内でも
 * 二重にclampするため、呼び出し側がどんな値を渡してもこれを超えることはない。
 */
export const UFO_BACKGROUND_ROTATION_MAX_DEG_PER_SEC = 12;

const ROTATION_DEG_PER_SEC: Record<UfoBackgroundRotationLevel, number> = {
  off: 0,
  weak: 6,
  standard: UFO_BACKGROUND_ROTATION_MAX_DEG_PER_SEC,
};

/**
 * 回転角(ラジアン)を、状態を持たない時間の単調増加関数として返す。常に同じ向きへ増え続けるだけ
 * なので「急激な方向反転」は構造的に発生しない。`reducedMotion`が有効な環境では、他の速度設定で
 * 一般的な`REDUCED_MOTION_SPEED_SCALE`(0.15倍への縮小)ではなく、回転だけは完全に0にする
 * （安全要件「prefers-reduced-motionが有効な環境では、回転を自動的にOFFにする」に対応）。
 */
export function ufoBackgroundRotationAngleRad(
  elapsedMs: number,
  level: UfoBackgroundRotationLevel,
  reducedMotion: boolean,
): number {
  if (reducedMotion) return 0;
  const degPerSec = Math.min(ROTATION_DEG_PER_SEC[level] ?? 0, UFO_BACKGROUND_ROTATION_MAX_DEG_PER_SEC);
  return (Math.max(0, elapsedMs) / 1000) * degPerSec * (Math.PI / 180);
}

export interface UfoTunnelParams {
  centerX: number;
  centerY: number;
  outerRadiusPx: number;
  /** 1.0が標準の透視投影。`TunnelDecorationRenderer`と同じ意味。 */
  depthPower: number;
  /** 奥行き移動の速度係数(reducedMotion時は呼び出し側がREDUCED_MOTION_SPEED_SCALEを掛けて渡す)。 */
  depthSpeedScale: number;
  rotationLevel: UfoBackgroundRotationLevel;
  reducedMotion: boolean;
  /** 多角形フレームの頂点数。 */
  sides: number;
}

const TUNNEL_RING_STEP = 3;
const TUNNEL_MIN_RADIUS_PX = 4;

/** 背景A：ネオンの立体トンネル。奥行き移動(非回転の既存ロジックを流用)＋緩やかな回転を重ねる。 */
export class UfoTunnelBackgroundRenderer {
  private readonly context: CanvasRenderingContext2D;

  constructor(canvas: HTMLCanvasElement) {
    const context = canvas.getContext("2d");
    if (!context) throw new Error("このブラウザではCanvas 2Dを利用できません。");
    this.context = context;
  }

  render(elapsedMs: number, backgroundColor: string, canvasWidth: number, canvasHeight: number, params: UfoTunnelParams): void {
    const ctx = this.context;
    ctx.fillStyle = backgroundColor;
    ctx.fillRect(0, 0, canvasWidth, canvasHeight);
    const { centerX, centerY, outerRadiusPx, depthPower, depthSpeedScale, sides } = params;
    if (outerRadiusPx <= 0 || sides < 3) return;
    const speedBUnitsPerSec = tunnelDepthSpeedBUnitsPerSec(depthSpeedScale);
    const rotationRad = ufoBackgroundRotationAngleRad(elapsedMs, params.rotationLevel, params.reducedMotion);

    ctx.save();
    ctx.shadowColor = "rgba(96, 200, 255, 0.85)";
    ctx.shadowBlur = 14;
    ctx.strokeStyle = "rgba(126, 203, 255, 0.85)";
    ctx.lineWidth = 2;
    let innerRadius = Number.POSITIVE_INFINITY;
    let outerRadius = 0;
    for (let ringIndex = 0; ringIndex < LAYER_B_RING_COUNT; ringIndex += TUNNEL_RING_STEP) {
      const radius = layerBRingRadiusPx(ringIndex, elapsedMs, { outerRadiusPx, depthPower, speedBUnitsPerSec });
      if (radius < TUNNEL_MIN_RADIUS_PX || radius > outerRadiusPx * 1.05) continue;
      innerRadius = Math.min(innerRadius, radius);
      outerRadius = Math.max(outerRadius, radius);
      ctx.beginPath();
      for (let vertex = 0; vertex <= sides; vertex++) {
        const angle = rotationRad + (Math.PI * 2 * vertex) / sides;
        const x = centerX + Math.cos(angle) * radius;
        const y = centerY + Math.sin(angle) * radius;
        if (vertex === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.globalAlpha = Math.max(0.15, 1 - radius / outerRadiusPx);
      ctx.stroke();
    }
    if (Number.isFinite(innerRadius) && outerRadius > innerRadius) {
      ctx.globalAlpha = 0.35;
      ctx.lineWidth = 1;
      for (let vertex = 0; vertex < sides; vertex++) {
        const angle = rotationRad + (Math.PI * 2 * vertex) / sides;
        ctx.beginPath();
        ctx.moveTo(centerX + Math.cos(angle) * innerRadius, centerY + Math.sin(angle) * innerRadius);
        ctx.lineTo(centerX + Math.cos(angle) * outerRadius, centerY + Math.sin(angle) * outerRadius);
        ctx.stroke();
      }
    }
    ctx.restore();
  }
}

export interface UfoStarfieldParams {
  centerX: number;
  centerY: number;
  outerRadiusPx: number;
  starCount: number;
  depthSpeedScale: number;
  rotationLevel: UfoBackgroundRotationLevel;
  reducedMotion: boolean;
}

/** 黄金角：星を均等かつ自然に見える配置にする（星ごとに固定の基準角度を持たせる）。 */
const GOLDEN_ANGLE_RAD = Math.PI * (3 - Math.sqrt(5));

/**
 * Van der Corput数列(基数2)：星ごとの初期半径を[0,1)へ均等に散らす。黄金角(角度)と同じ
 * 単純な線形数列(i*定数)を半径にも使うと、角度・半径が一緒に増えて渦巻き状に見えてしまう
 * ため、ビット反転で並び順をかき混ぜるこちらを使い、自然な散らばりにする。
 */
function vanDerCorput(index: number): number {
  let result = 0;
  let fraction = 0.5;
  let n = index;
  while (n > 0) {
    result += fraction * (n % 2);
    n = Math.floor(n / 2);
    fraction /= 2;
  }
  return result;
}

const STARFIELD_MIN_RADIUS_PX = 6;
/**
 * 基準速度(px/秒、depthSpeedScale=1のとき)。Layer B(トンネル)の奥行き速度とは完全に独立した、
 * このスターフィールド専用の値。中心から外側へ一定速度で線形に流れる(トンネルの透視投影の
 * ような反比例ではない)ため、どの瞬間を切り取っても星が画面全体に均等に分布して見える。
 */
const STARFIELD_BASE_SPEED_PX_PER_SEC = 260;

function wrapWithinRange(value: number, range: number): number {
  return ((value % range) + range) % range;
}

/** 背景B：高速スターフィールド。中心から外側へ流れる光の線＋任意のごく緩い回転成分。 */
export class UfoStarfieldBackgroundRenderer {
  private readonly context: CanvasRenderingContext2D;

  constructor(canvas: HTMLCanvasElement) {
    const context = canvas.getContext("2d");
    if (!context) throw new Error("このブラウザではCanvas 2Dを利用できません。");
    this.context = context;
  }

  render(elapsedMs: number, backgroundColor: string, canvasWidth: number, canvasHeight: number, params: UfoStarfieldParams): void {
    const ctx = this.context;
    ctx.fillStyle = backgroundColor;
    ctx.fillRect(0, 0, canvasWidth, canvasHeight);
    const { centerX, centerY, outerRadiusPx, starCount, depthSpeedScale } = params;
    if (outerRadiusPx <= 0 || starCount <= 0) return;
    const speedPxPerSec = STARFIELD_BASE_SPEED_PX_PER_SEC * depthSpeedScale;
    const rangePx = Math.max(1, outerRadiusPx - STARFIELD_MIN_RADIUS_PX);
    const rotationRad = ufoBackgroundRotationAngleRad(elapsedMs, params.rotationLevel, params.reducedMotion);

    ctx.save();
    ctx.strokeStyle = "rgba(232, 232, 236, 0.9)";
    ctx.shadowColor = "rgba(232, 232, 236, 0.6)";
    ctx.shadowBlur = 4;
    ctx.lineCap = "round";
    for (let i = 0; i < starCount; i++) {
      const angle = i * GOLDEN_ANGLE_RAD + rotationRad;
      const seedOffsetPx = vanDerCorput(i) * rangePx;
      const outer = STARFIELD_MIN_RADIUS_PX + wrapWithinRange(seedOffsetPx + speedPxPerSec * (elapsedMs / 1000), rangePx);
      const t = Math.min(1, outer / outerRadiusPx);
      const inner = Math.max(0, outer - 6 - t * 20);
      ctx.globalAlpha = Math.max(0.22, t);
      ctx.lineWidth = Math.max(0.9, t * 2);
      ctx.beginPath();
      ctx.moveTo(centerX + Math.cos(angle) * inner, centerY + Math.sin(angle) * inner);
      ctx.lineTo(centerX + Math.cos(angle) * outer, centerY + Math.sin(angle) * outer);
      ctx.stroke();
    }
    ctx.restore();
  }
}
