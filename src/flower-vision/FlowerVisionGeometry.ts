import { CIRCLE_SEGMENTS } from "./FlowerVisionConstants";

export type Vector3 = readonly [number, number, number];
export interface FlowerVisionGeometry {
  readonly points: readonly Vector3[];
  readonly circlePoints: readonly Vector3[];
  readonly circles: Float32Array;
  readonly circleCount: number;
  readonly pointsPerCircle: number;
  readonly radii: readonly number[];
  readonly neighbors: readonly (readonly number[])[];
}

const cache = new Map<number, FlowerVisionGeometry>();
const phi = (1 + Math.sqrt(5)) / 2;
const rawVertices: readonly Vector3[] = [
  [-1, phi, 0], [1, phi, 0], [-1, -phi, 0], [1, -phi, 0],
  [0, -1, phi], [0, 1, phi], [0, -1, -phi], [0, 1, -phi],
  [phi, 0, -1], [phi, 0, 1], [-phi, 0, -1], [-phi, 0, 1],
];
const vertices: readonly Vector3[] = rawVertices.map(normalize);
const faces: readonly (readonly [number, number, number])[] = [
  [0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11],
  [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8],
  [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9],
  [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1],
];

export function getFlowerVisionGeometry(frequency: number): FlowerVisionGeometry {
  const saved = cache.get(frequency);
  if (saved) return saved;
  const pointIndices = new Map<string, number>();
  const points: Vector3[] = [];
  const triangles: Array<readonly [number, number, number]> = [];
  const add = (point: Vector3): number => {
    const key = point.map((value) => value.toFixed(6)).join(",");
    const existing = pointIndices.get(key);
    if (existing !== undefined) return existing;
    const index = points.length;
    points.push(point);
    pointIndices.set(key, index);
    return index;
  };
  for (const [a, b, c] of faces) {
    const local: number[][] = [];
    for (let i = 0; i <= frequency; i += 1) {
      local[i] = [];
      for (let j = 0; j <= frequency - i; j += 1) local[i][j] = add(facePoint(vertices[a], vertices[b], vertices[c], i, j, frequency));
    }
    for (let i = 0; i < frequency; i += 1) for (let j = 0; j < frequency - i; j += 1) {
      triangles.push([local[i][j], local[i + 1][j], local[i][j + 1]]);
      if (j < frequency - i - 1) triangles.push([local[i + 1][j], local[i + 1][j + 1], local[i][j + 1]]);
    }
  }
  const neighborSets = points.map(() => new Set<number>());
  for (const triangle of triangles) {
    for (const [left, right] of [[0, 1], [1, 2], [2, 0]] as const) {
      neighborSets[triangle[left]].add(triangle[right]);
      neighborSets[triangle[right]].add(triangle[left]);
    }
  }
  const neighbors = neighborSets.map((set) => [...set]);
  const radii = points.map((point, index) => average(neighbors[index].map((other) => angle(point, points[other]))));
  const circlePoints: Vector3[] = [];
  for (let index = 0; index < points.length; index += 1) {
    const center = points[index];
    const axis: Vector3 = Math.abs(center[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0];
    const e1 = normalize(cross(center, axis));
    const e2 = cross(center, e1);
    for (let k = 0; k <= CIRCLE_SEGMENTS; k += 1) {
      const t = 2 * Math.PI * k / CIRCLE_SEGMENTS;
      const point = combine(center, Math.cos(radii[index]), combine(e1, Math.sin(radii[index]) * Math.cos(t), scale(e2, Math.sin(radii[index]) * Math.sin(t))));
      circlePoints.push(point);
    }
  }
  const result: FlowerVisionGeometry = { points, circlePoints, circles: new Float32Array(circlePoints.flat()), circleCount: points.length, pointsPerCircle: CIRCLE_SEGMENTS + 1, radii, neighbors };
  cache.set(frequency, result);
  return result;
}

function facePoint(a: Vector3, b: Vector3, c: Vector3, i: number, j: number, frequency: number): Vector3 {
  const sum = i + j;
  if (sum === 0) return a;
  return normalize(slerp(slerp(a, b, sum / frequency), slerp(a, c, sum / frequency), j / sum));
}
export function normalize(value: Vector3): Vector3 { const length = Math.hypot(...value); return [value[0] / length, value[1] / length, value[2] / length]; }
export function cross(a: Vector3, b: Vector3): Vector3 { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; }
export function dot(a: Vector3, b: Vector3): number { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
export function angle(a: Vector3, b: Vector3): number { return Math.acos(Math.max(-1, Math.min(1, dot(a, b)))); }
function scale(a: Vector3, factor: number): Vector3 { return [a[0] * factor, a[1] * factor, a[2] * factor]; }
function combine(a: Vector3, aFactor: number, b: Vector3): Vector3 { return [a[0] * aFactor + b[0], a[1] * aFactor + b[1], a[2] * aFactor + b[2]]; }
function slerp(a: Vector3, b: Vector3, t: number): Vector3 { const theta = angle(a, b); return normalize(combine(a, Math.sin((1 - t) * theta) / Math.sin(theta), scale(b, Math.sin(t * theta) / Math.sin(theta)))); }
function average(values: readonly number[]): number { return values.reduce((total, value) => total + value, 0) / values.length; }
