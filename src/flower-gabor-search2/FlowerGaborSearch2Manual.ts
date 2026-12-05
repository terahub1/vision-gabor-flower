import { DRAG_DEG_PER_CSS_PX, MANUAL_RESET_S, type Pose } from "./FlowerGaborSearch2Constants";
import { normalize, type Vector3 } from "../flower-vision/FlowerVisionGeometry";
import { rotatePoint } from "../flower-vision/FlowerVisionRenderer";
export type Quaternion = readonly [number, number, number, number];
type Matrix = readonly [readonly [number, number, number], readonly [number, number, number], readonly [number, number, number]];
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
export const noManualRotation = (): Quaternion => [1, 0, 0, 0];
export function normalizeQuaternion(q: Quaternion): Quaternion { const n = Math.hypot(...q) || 1; return [q[0] / n, q[1] / n, q[2] / n, q[3] / n]; }
export function multiplyQuaternions(a: Quaternion, b: Quaternion): Quaternion { return [a[0]*b[0]-a[1]*b[1]-a[2]*b[2]-a[3]*b[3], a[0]*b[1]+a[1]*b[0]+a[2]*b[3]-a[3]*b[2], a[0]*b[2]-a[1]*b[3]+a[2]*b[0]+a[3]*b[1], a[0]*b[3]+a[1]*b[2]-a[2]*b[1]+a[3]*b[0]]; }
const mul = multiplyQuaternions;
const axis = (x: number, y: number, z: number, a: number): Quaternion => [Math.cos(a / 2), x*Math.sin(a / 2), y*Math.sin(a / 2), z*Math.sin(a / 2)];
export function dragRotation(dxCssPx: number, dyCssPx: number): Quaternion { const d = Math.PI / 180 * DRAG_DEG_PER_CSS_PX; return mul(axis(1, 0, 0, dyCssPx*d), axis(0, 1, 0, dxCssPx*d)); }
export function applyDrag(q: Quaternion, dx: number, dy: number): Quaternion { return normalizeQuaternion(mul(dragRotation(dx, dy), q)); }
export function quaternionBetween(from: Vector3, to: Vector3): Quaternion {
  const d = from[0]*to[0] + from[1]*to[1] + from[2]*to[2];
  if (d < -0.999999) return [0, 0, 1, 0];
  const cx = from[1]*to[2]-from[2]*to[1], cy = from[2]*to[0]-from[0]*to[2], cz = from[0]*to[1]-from[1]*to[0];
  return normalizeQuaternion([1 + d, cx, cy, cz]);
}
export function slerp(a: Quaternion, b0: Quaternion, t: number): Quaternion {
  let b = b0; let d = a[0]*b[0]+a[1]*b[1]+a[2]*b[2]+a[3]*b[3];
  if (d < 0) { b = [-b[0], -b[1], -b[2], -b[3]]; d = -d; }
  d = clamp(d, -1, 1);
  if (d > 0.9995) return normalizeQuaternion([a[0]+(b[0]-a[0])*t, a[1]+(b[1]-a[1])*t, a[2]+(b[2]-a[2])*t, a[3]+(b[3]-a[3])*t]);
  const theta = Math.acos(d), sinTheta = Math.sin(theta);
  const wa = Math.sin((1 - t)*theta)/sinTheta, wb = Math.sin(t*theta)/sinTheta;
  return [wa*a[0]+wb*b[0], wa*a[1]+wb*b[1], wa*a[2]+wb*b[2], wa*a[3]+wb*b[3]];
}
export function poseToMatrix(p: Pose): Matrix { const cy=Math.cos(p.yaw), sy=Math.sin(p.yaw), cp=Math.cos(p.pitch), sp=Math.sin(p.pitch), cr=Math.cos(p.roll), sr=Math.sin(p.roll); return [[cr*cy-sr*sp*sy,-sr*cp,cr*sy+sr*sp*cy],[sr*cy+cr*sp*sy,cr*cp,sr*sy-cr*sp*cy],[-cp*sy,sp,cp*cy]]; }
const mm = (a: Matrix, b: Matrix): Matrix => [[0,1,2].map(j=>a[0][0]*b[0][j]+a[0][1]*b[1][j]+a[0][2]*b[2][j]) as [number,number,number],[0,1,2].map(j=>a[1][0]*b[0][j]+a[1][1]*b[1][j]+a[1][2]*b[2][j]) as [number,number,number],[0,1,2].map(j=>a[2][0]*b[0][j]+a[2][1]*b[1][j]+a[2][2]*b[2][j]) as [number,number,number]];
export function quaternionToMatrix(q0: Quaternion): Matrix { const [w,x,y,z]=normalizeQuaternion(q0); return [[1-2*(y*y+z*z),2*(x*y-z*w),2*(x*z+y*w)],[2*(x*y+z*w),1-2*(x*x+z*z),2*(y*z-x*w)],[2*(x*z-y*w),2*(y*z+x*w),1-2*(x*x+y*y)]]; }
export function matrixToPose(r: Matrix, scale: number): Pose { const pitch=Math.asin(clamp(r[2][1],-1,1)), cp=Math.cos(pitch), yaw=Math.abs(cp)>1e-9?Math.atan2(-r[2][0],r[2][2]):0, roll=Math.abs(cp)>1e-9?Math.atan2(-r[0][1],r[1][1]):Math.atan2(r[1][0],r[0][0]); return { yaw,pitch,roll,scale }; }
export function composePose(auto: Pose, q: Quaternion): Pose { return matrixToPose(mm(quaternionToMatrix(q),poseToMatrix(auto)),auto.scale); }
export function focusRotation(autoPose: Pose, q0: Quaternion, correctCenter: Vector3, t: number): Quaternion {
  const w = normalize(rotatePoint(correctCenter, composePose(autoPose, q0)));
  const a = quaternionBetween(w, [0, 0, 1]);
  const q1 = normalizeQuaternion(mul(a, q0));
  return slerp(q0, q1, t);
}
export function resetStep(start: Quaternion, elapsed: number): Quaternion { const t=clamp(elapsed/MANUAL_RESET_S,0,1), s=t*t*(3-2*t), q=normalizeQuaternion(start), sign=q[0]<0?-1:1, target:Quaternion=[sign,0,0,0], d=clamp(Math.abs(q[0]),-1,1); if(d>.9995)return normalizeQuaternion([q[0]+(target[0]-q[0])*s,q[1]*(1-s),q[2]*(1-s),q[3]*(1-s)]); const a=Math.acos(d), f=Math.sin(a); return [Math.sin((1-s)*a)/f*q[0]+Math.sin(s*a)/f*target[0],Math.sin((1-s)*a)/f*q[1],Math.sin((1-s)*a)/f*q[2],Math.sin((1-s)*a)/f*q[3]]; }
