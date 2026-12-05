/**
 * 「ワープ × Flower × GABOR探し」のBGM再生。
 * 曲ファイルは`public/bgm/`に置く（bgm-01.mp3・bgm-02.mp3）。
 * 2曲を交互にくり返し流す（今のしくみ：一覧を使い切るとシャッフルし直し、直前の曲が続けて流れないようにしている）。
 */

export const BGM_TRACK_NAMES = ["bgm-01.mp3", "bgm-02.mp3"] as const;

export const BGM_VOLUME = 0.5;
/** 流し始め・BGMボタンのオン／オフの音量の上げ下げにかける秒数。 */
export const BGM_FADE_S = 1;
/** おわりの画面・「やめる」で音を下げて止めるのにかける秒数。 */
export const BGM_END_FADE_S = 2;
/** 今の曲の残りがこの秒数になったら、次の曲の読み込みを始める。 */
export const BGM_PRELOAD_BEFORE_END_S = 10;

export function bgmTrackUrl(name: string): string {
  return `${import.meta.env.BASE_URL}bgm/${name}`;
}

/**
 * `list`をシャッフルする。`last`が渡されたときは、先頭が`last`と同じにならないようにする
 * （直前の曲が続けて流れないように）。
 */
export function shuffleTracks<T>(list: readonly T[], last: T | undefined, random: () => number = Math.random): T[] {
  const shuffled = [...list];
  for (let i = shuffled.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  if (last !== undefined && shuffled.length > 1 && shuffled[0] === last) {
    const swapWith = 1 + Math.floor(random() * (shuffled.length - 1));
    [shuffled[0], shuffled[swapWith]] = [shuffled[swapWith], shuffled[0]];
  }
  return shuffled;
}

/** `createBgmPlayer`がテストから偽物を差し込めるようにする、`HTMLAudioElement`の最小限の形。 */
export interface BgmAudioElement {
  src: string;
  volume: number;
  currentTime: number;
  readonly duration: number;
  readonly paused: boolean;
  play(): Promise<void> | void;
  pause(): void;
  load(): void;
  addEventListener(type: "ended" | "error" | "timeupdate", listener: () => void): void;
  removeEventListener(type: "ended" | "error" | "timeupdate", listener: () => void): void;
}

export interface CreateBgmPlayerOptions {
  /** 省略時`BGM_TRACK_NAMES`。テスト用に差し替え可能。 */
  tracks?: readonly string[];
  random?: () => number;
  /** 省略時`new Audio()`。テストで偽物を差し込む。 */
  createAudio?: () => BgmAudioElement;
  /** 省略時`bgmTrackUrl`。 */
  trackUrl?: (name: string) => string;
  /** `play()`が失敗した（自動再生がブロックされた）ときに呼ぶ。勝手にやり直さない。 */
  onAutoplayBlocked?: () => void;
}

export interface BgmPlayer {
  /** シャッフルして最初の曲から流し始める。1秒で音を上げる。 */
  start(): void;
  /** フェードなしで止める(一時停止の表示用)。 */
  pause(): void;
  /** フェードなしで、止めたところから続きを流す(一時停止の表示用)。 */
  resume(): void;
  /** `ms`かけて音量を0にしてから止める(おわりの画面・「やめる」用)。 */
  fadeOutAndStop(ms: number): void;
  /** BGMボタンのオン／オフ。`BGM_FADE_S`秒かけて音量を上げ下げする。 */
  setEnabled(on: boolean): void;
  /** すぐ止めて解放する(画面を閉じるとき)。 */
  destroy(): void;
}

function safePlay(audio: BgmAudioElement, onAutoplayBlocked: (() => void) | undefined): void {
  const result = audio.play();
  if (result && typeof (result as Promise<void>).catch === "function") {
    (result as Promise<void>).catch(() => onAutoplayBlocked?.());
  }
}

/** ブラウザ外(テスト)では`requestAnimationFrame`が無いので、`setTimeout`で代える。 */
const requestFrame = (callback: () => void): number => {
  if (typeof requestAnimationFrame === "function") return requestAnimationFrame(callback);
  return setTimeout(callback, 16) as unknown as number;
};
const cancelFrame = (handle: number): void => {
  if (typeof cancelAnimationFrame === "function") { cancelAnimationFrame(handle); return; }
  clearTimeout(handle);
};

export function createBgmPlayer(options: CreateBgmPlayerOptions = {}): BgmPlayer {
  const tracks = options.tracks ?? BGM_TRACK_NAMES;
  const random = options.random ?? Math.random;
  const createAudio = options.createAudio ?? ((): BgmAudioElement => new Audio());
  const toUrl = options.trackUrl ?? bgmTrackUrl;

  const audio = createAudio();
  audio.volume = 0;

  let queue: string[] = [];
  let lastTrack: string | undefined;
  let enabled = true;
  let destroyed = false;
  let preloaded: BgmAudioElement | undefined;
  let preloadedForTrack: string | undefined;

  let fadeFrameHandle: number | undefined;
  let fadeStartVolume = 0;
  let fadeTargetVolume = 0;
  let fadeDurationMs = 0;
  let fadeStartedAt = 0;
  let fadeOnComplete: (() => void) | undefined;

  const now = (): number => (typeof performance !== "undefined" ? performance.now() : Date.now());

  function cancelFade(): void {
    if (fadeFrameHandle !== undefined) { cancelFrame(fadeFrameHandle); fadeFrameHandle = undefined; }
    fadeOnComplete = undefined;
  }

  function fadeTo(target: number, ms: number, onComplete?: () => void): void {
    cancelFade();
    fadeStartVolume = audio.volume;
    fadeTargetVolume = target;
    fadeDurationMs = Math.max(0, ms);
    fadeStartedAt = now();
    fadeOnComplete = onComplete;
    if (fadeDurationMs === 0) { audio.volume = target; const done = fadeOnComplete; fadeOnComplete = undefined; done?.(); return; }
    const step = (): void => {
      const t = Math.min(1, (now() - fadeStartedAt) / fadeDurationMs);
      audio.volume = fadeStartVolume + (fadeTargetVolume - fadeStartVolume) * t;
      if (t < 1) { fadeFrameHandle = requestFrame(step); } else {
        fadeFrameHandle = undefined;
        const done = fadeOnComplete;
        fadeOnComplete = undefined;
        done?.();
      }
    };
    fadeFrameHandle = requestFrame(step);
  }

  function discardPreload(): void {
    if (!preloaded) return;
    preloaded.src = "";
    preloaded = undefined;
    preloadedForTrack = undefined;
  }

  function nextTrack(): string {
    if (queue.length === 0) queue = shuffleTracks(tracks, lastTrack, random);
    const track = queue.shift()!;
    lastTrack = track;
    return track;
  }

  function playTrack(track: string): void {
    discardPreload();
    audio.src = toUrl(track);
    audio.currentTime = 0;
    safePlay(audio, options.onAutoplayBlocked);
  }

  function advanceToNextTrack(): void {
    if (destroyed) return;
    playTrack(nextTrack());
  }

  function onEnded(): void { advanceToNextTrack(); }
  function onError(): void { advanceToNextTrack(); }
  function onTimeUpdate(): void {
    if (destroyed) return;
    const duration = audio.duration;
    if (!Number.isFinite(duration) || duration <= 0) return;
    const remaining = duration - audio.currentTime;
    if (remaining > BGM_PRELOAD_BEFORE_END_S) return;
    if (queue.length === 0) queue = shuffleTracks(tracks, lastTrack, random);
    const upcoming = queue[0];
    if (upcoming === undefined || preloadedForTrack === upcoming) return;
    discardPreload();
    preloaded = createAudio();
    preloaded.src = toUrl(upcoming);
    preloaded.load();
    preloadedForTrack = upcoming;
  }

  audio.addEventListener("ended", onEnded);
  audio.addEventListener("error", onError);
  audio.addEventListener("timeupdate", onTimeUpdate);

  function start(): void {
    if (destroyed) return;
    queue = shuffleTracks(tracks, undefined, random);
    playTrack(nextTrack());
    fadeTo(enabled ? BGM_VOLUME : 0, BGM_FADE_S * 1000);
  }

  function pause(): void {
    if (destroyed) return;
    audio.pause();
  }

  function resume(): void {
    if (destroyed || !enabled) return;
    safePlay(audio, options.onAutoplayBlocked);
  }

  function fadeOutAndStop(ms: number): void {
    if (destroyed) return;
    fadeTo(0, ms, () => { audio.pause(); });
  }

  function setEnabled(on: boolean): void {
    if (destroyed || enabled === on) return;
    enabled = on;
    if (on) {
      fadeTo(BGM_VOLUME, BGM_FADE_S * 1000);
      safePlay(audio, options.onAutoplayBlocked);
    } else {
      fadeTo(0, BGM_FADE_S * 1000, () => { audio.pause(); });
    }
  }

  function destroy(): void {
    if (destroyed) return;
    destroyed = true;
    cancelFade();
    discardPreload();
    audio.removeEventListener("ended", onEnded);
    audio.removeEventListener("error", onError);
    audio.removeEventListener("timeupdate", onTimeUpdate);
    audio.pause();
    audio.src = "";
  }

  return { start, pause, resume, fadeOutAndStop, setEnabled, destroy };
}
