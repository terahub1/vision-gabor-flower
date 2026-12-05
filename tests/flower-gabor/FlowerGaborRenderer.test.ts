import { describe, expect, it } from "vitest";
import { getFlowerVisionGeometry } from "../../src/flower-vision/FlowerVisionGeometry";
import { drawFlowerVision } from "../../src/flower-vision/FlowerVisionRenderer";
import { drawFlowerGabor } from "../../src/flower-gabor/FlowerGaborRenderer";

class RecordingContext {
  readonly commands: unknown[][] = [];
  fillStyle = "";
  strokeStyle = "";
  lineWidth = 1;
  fillRect(...args: number[]) { this.commands.push(["fillRect", ...args, this.fillStyle]); }
  beginPath() { this.commands.push(["beginPath"]); }
  arc(...args: number[]) { this.commands.push(["arc", ...args]); }
  moveTo(...args: number[]) { this.commands.push(["moveTo", ...args]); }
  lineTo(...args: number[]) { this.commands.push(["lineTo", ...args]); }
  stroke() { this.commands.push(["stroke", this.strokeStyle, this.lineWidth]); }
}

const pose = { yaw: 0.5, pitch: 0.35, roll: 0.1, scale: 1 };

describe("Flower Gabor renderer", () => {
  it("issues the same drawing commands as FLOWER VISION without a patch", () => {
    const geometry = getFlowerVisionGeometry(2);
    const reference = new RecordingContext();
    const candidate = new RecordingContext();
    drawFlowerVision(reference as unknown as CanvasRenderingContext2D, geometry, pose, 640, 480, 2);
    drawFlowerGabor(candidate as unknown as CanvasRenderingContext2D, geometry, pose, 640, 480, 2, undefined, 0);
    expect(candidate.commands).toEqual(reference.commands);
  });

  it("does not allocate or write a patch canvas when the center is far behind", () => {
    const context = new RecordingContext();
    const center = [Math.cos(Math.PI / 9) * Math.sin(-0.5), Math.sin(Math.PI / 9), Math.cos(Math.PI / 9) * Math.cos(-0.5)] as const;
    const north = [-Math.sin(Math.PI / 9) * Math.sin(-0.5), Math.cos(Math.PI / 9), -Math.sin(Math.PI / 9) * Math.cos(-0.5)] as const;
    const east = [Math.cos(-0.5), 0, -Math.sin(-0.5)] as const;
    const gabor = { frame: { center, north, east }, orientationDeg: 0 };
    const originalDocument = globalThis.document;
    let allocated = false;
    Object.defineProperty(globalThis, "document", { configurable: true, value: { createElement: () => { allocated = true; throw new Error("unexpected patch canvas"); } } });
    try {
      drawFlowerGabor(context as unknown as CanvasRenderingContext2D, getFlowerVisionGeometry(2), { yaw: Math.PI, pitch: 0, roll: 0, scale: 1 }, 200, 200, 1, gabor, 0);
    } finally {
      if (originalDocument === undefined) delete (globalThis as { document?: Document }).document;
      else Object.defineProperty(globalThis, "document", { configurable: true, value: originalDocument });
    }
    expect(allocated).toBe(false);
  });
});
