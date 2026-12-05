export const MEAN_LUMINANCE = 128;

/**
 * Phase 0. orientationDegrees 0 = vertical stripes (luminance varies along x); the envelope
 * (x*x+y*y) is circular so only the carrier axis is rotated. Contrast is 0..1.
 */
export function gaborLuminance(
  x: number, y: number, lambda: number, contrast: number, orientationDegrees = 0,
): number {
  const sigma = lambda;
  const theta = orientationDegrees * Math.PI / 180;
  const carrierAxis = x * Math.cos(theta) + y * Math.sin(theta);
  return MEAN_LUMINANCE * (1 + contrast * Math.exp(-(x * x + y * y) / (2 * sigma * sigma))
    * Math.cos(2 * Math.PI * carrierAxis / lambda));
}

export class GaborRenderer {
  private readonly context: CanvasRenderingContext2D;
  private patch?: ImageData;

  constructor(readonly canvas: HTMLCanvasElement) {
    const context = canvas.getContext("2d", { alpha: false });
    if (!context) throw new Error("このブラウザでは信号を表示できません。");
    this.context = context;
    canvas.style.display = "block";
    canvas.style.background = "rgb(128, 128, 128)";
  }

  prepare(
    lambdaCssPx: number, contrastPercent: number, orientationDegrees = 0, dpr = window.devicePixelRatio || 1,
  ): void {
    if (!(lambdaCssPx > 0) || !Number.isFinite(lambdaCssPx) || !(dpr > 0)
      || !Number.isFinite(dpr) || contrastPercent < 1 || contrastPercent > 100
      || !Number.isFinite(orientationDegrees)) {
      throw new Error("信号の設定を確認してください。");
    }
    // CSS area is exactly 6 sigma. Only the physical pixel count must be rounded.
    const side = 6 * lambdaCssPx;
    const pixels = Math.max(1, Math.round(side * dpr));
    this.canvas.style.width = `${side}px`;
    this.canvas.style.height = `${side}px`;
    this.canvas.width = pixels;
    this.canvas.height = pixels;
    const patch = this.context.createImageData(pixels, pixels);
    for (let row = 0; row < pixels; row++) {
      const y = ((row + 0.5) / pixels - 0.5) * side;
      for (let col = 0; col < pixels; col++) {
        const x = ((col + 0.5) / pixels - 0.5) * side;
        const value = gaborLuminance(x, y, lambdaCssPx, contrastPercent / 100, orientationDegrees);
        const offset = (row * pixels + col) * 4;
        patch.data[offset] = patch.data[offset + 1] = patch.data[offset + 2] = value;
        patch.data[offset + 3] = 255;
      }
    }
    this.patch = patch;
    this.blank();
  }

  blank(): void {
    this.context.fillStyle = "rgb(128, 128, 128)";
    this.context.fillRect(0, 0, this.canvas.width, this.canvas.height);
  }

  fixation(): void {
    this.blank();
    const size = this.canvas.width;
    const ratio = size / Number.parseFloat(this.canvas.style.width);
    this.context.fillStyle = "#303030";
    this.context.fillRect(size / 2 - 4 * ratio, size / 2 - ratio / 2, 8 * ratio, ratio);
    this.context.fillRect(size / 2 - ratio / 2, size / 2 - 4 * ratio, ratio, 8 * ratio);
  }

  stimulus(): void {
    if (this.patch) this.context.putImageData(this.patch, 0, 0);
  }
}
