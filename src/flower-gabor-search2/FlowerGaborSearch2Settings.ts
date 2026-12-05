import { DENSITY_OPTIONS } from "../flower-vision/FlowerVisionConstants";
import { FALLBACK_LATITUDE_DEG, LATITUDE_OPTIONS_DEG, SEARCH2_SPEED_OPTIONS } from "./FlowerGaborSearch2Constants";
import { meetsMinimumTapAt2 } from "./FlowerGaborSearch2Grid";

export type Choice<T> = "random" | T;
export interface Search2Settings { latitude: Choice<number>; speed: Choice<number>; frequency: Choice<number>; }
export interface ResolvedSearch2Settings { latitudeDeg: number; speedMultiplier: number; frequency: number; belowMinimumTap: boolean; }

export function createSearch2Settings(): Search2Settings {
  return { latitude: "random", speed: "random", frequency: "random" };
}

export function resolveSearch2Settings(
  settings: Search2Settings,
  sphereRadiusCssPx: number,
  random: () => number = Math.random,
): ResolvedSearch2Settings {
  let latitudeDeg: number;
  if (settings.latitude === "random") {
    const candidates = LATITUDE_OPTIONS_DEG.filter((latitude) => meetsMinimumTapAt2(latitude, sphereRadiusCssPx));
    latitudeDeg = candidates.length > 0 ? candidates[Math.floor(random() * candidates.length)] : FALLBACK_LATITUDE_DEG;
  } else {
    latitudeDeg = settings.latitude;
  }
  const speedMultiplier = settings.speed === "random"
    ? SEARCH2_SPEED_OPTIONS[Math.floor(random() * SEARCH2_SPEED_OPTIONS.length)].multiplier
    : settings.speed;
  const frequency = settings.frequency === "random"
    ? DENSITY_OPTIONS[Math.floor(random() * DENSITY_OPTIONS.length)].frequency
    : settings.frequency;
  const belowMinimumTap = !meetsMinimumTapAt2(latitudeDeg, sphereRadiusCssPx);
  return { latitudeDeg, speedMultiplier, frequency, belowMinimumTap };
}
