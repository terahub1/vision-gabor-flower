import { EASE_TIME_CONSTANT_S, INITIAL_ROLL, INITIAL_YAW, MAX_FRAME_DT_S, PITCH_AMPLITUDE_RAD, PITCH_CENTER_RAD, PITCH_PERIOD_S, ROLL_SPEED_RAD_PER_S, YAW_SPEED_RAD_PER_S } from "../flower-vision/FlowerVisionConstants";
import { createFlowerVisionMotion, flowerVisionPose, updateFlowerVisionMotion, type FlowerVisionMotion, type FlowerVisionPose } from "../flower-vision/FlowerVisionMotion";
import { CAMERA_DISTANCE } from "../flower-vision/FlowerVisionConstants";
import { rotatePoint } from "../flower-vision/FlowerVisionRenderer";
import { DEFAULT_SPEED_MULTIPLIER, GABOR_LONGITUDE_DEG, START_SEARCH_MAX_S, START_SEARCH_STEP_S } from "./FlowerGaborConstants";
import { dot, type Vector3 } from "../flower-vision/FlowerVisionGeometry";
import { gaborCenter } from "./FlowerGaborPatch";

export type FlowerGaborCondition = "none-rotating" | "gabor-static" | "gabor-rotating";
export interface FlowerGaborMotion { flower: FlowerVisionMotion; speed: number; speedTarget: number; }
const startTimes = new Map<number, number>();

function modeFor(condition: FlowerGaborCondition): "A" | "B" {
  return condition === "gabor-static" ? "A" : "B";
}

function surfaceFacing(point: Vector3): number {
  const towardCamera = [ -point[0], -point[1], CAMERA_DISTANCE - point[2] ] as const;
  const length = Math.hypot(...towardCamera);
  return dot(point, towardCamera) / length;
}

export function startTimeFor(latitudeDeg: number): number {
  const cached = startTimes.get(latitudeDeg);
  if (cached !== undefined) return cached;
  const center = gaborCenter(latitudeDeg, GABOR_LONGITUDE_DEG);
  let bestTime = 0;
  let bestFacing = -Infinity;
  const steps = Math.round(START_SEARCH_MAX_S / START_SEARCH_STEP_S);
  for (let index = 0; index <= steps; index += 1) {
    const motionTime = index * START_SEARCH_STEP_S;
    const pose: FlowerVisionPose = {
      yaw: INITIAL_YAW + YAW_SPEED_RAD_PER_S * motionTime,
      pitch: PITCH_CENTER_RAD + PITCH_AMPLITUDE_RAD * Math.sin(2 * Math.PI * motionTime / PITCH_PERIOD_S),
      roll: INITIAL_ROLL + ROLL_SPEED_RAD_PER_S * motionTime,
      scale: 1,
    };
    const facing = surfaceFacing(rotatePoint(center, pose));
    if (facing > bestFacing) { bestFacing = facing; bestTime = motionTime; }
  }
  startTimes.set(latitudeDeg, bestTime);
  return bestTime;
}

export function createFlowerGaborMotion(condition: FlowerGaborCondition, latitudeDeg: number): FlowerGaborMotion {
  const flower = { ...createFlowerVisionMotion(modeFor(condition)), motionTime: startTimeFor(latitudeDeg) };
  return { flower, speed: DEFAULT_SPEED_MULTIPLIER, speedTarget: DEFAULT_SPEED_MULTIPLIER };
}

export function startCondition(
  condition: FlowerGaborCondition,
  latitudeDeg: number,
  current: FlowerGaborMotion,
): FlowerGaborMotion {
  const flower = { ...createFlowerVisionMotion(modeFor(condition)), motionTime: startTimeFor(latitudeDeg) };
  return { flower, speed: current.speed, speedTarget: current.speedTarget };
}

export function updateFlowerGaborMotion(state: FlowerGaborMotion, elapsedSeconds: number): FlowerGaborMotion {
  const nextFlower = updateFlowerVisionMotion(state.flower, elapsedSeconds);
  const dt = Math.max(0, Math.min(MAX_FRAME_DT_S, elapsedSeconds));
  const k = 1 - Math.exp(-dt / EASE_TIME_CONSTANT_S);
  let speed = state.speed + (state.speedTarget - state.speed) * k;
  if (Math.abs(state.speedTarget - speed) < 0.001) speed = state.speedTarget;
  const flower = { ...nextFlower, motionTime: state.flower.motionTime + (nextFlower.motionTime - state.flower.motionTime) * speed, pulseFactor: 0 };
  return { flower, speed, speedTarget: state.speedTarget };
}

export function flowerGaborPose(state: FlowerGaborMotion): FlowerVisionPose { return flowerVisionPose(state.flower); }

export function visibleFraction(latitudeDeg: number, durationSeconds = 3600, stepSeconds = 0.1): number {
  const center = gaborCenter(latitudeDeg, GABOR_LONGITUDE_DEG);
  const iterations = Math.floor(durationSeconds / stepSeconds);
  let visible = 0;
  for (let index = 0; index < iterations; index += 1) {
    const time = index * stepSeconds;
    const point = rotatePoint(center, {
      yaw: INITIAL_YAW + YAW_SPEED_RAD_PER_S * time,
      pitch: PITCH_CENTER_RAD + PITCH_AMPLITUDE_RAD * Math.sin(2 * Math.PI * time / PITCH_PERIOD_S),
      roll: INITIAL_ROLL + ROLL_SPEED_RAD_PER_S * time,
    });
    if (surfaceFacing(point) > 0) visible += 1;
  }
  return iterations ? visible / iterations : 0;
}
