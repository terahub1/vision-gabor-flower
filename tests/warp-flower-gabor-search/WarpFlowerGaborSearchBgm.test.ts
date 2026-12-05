import { describe, expect, it } from "vitest";
import {
  BGM_TRACK_NAMES, bgmTrackUrl, createBgmPlayer, shuffleTracks, type BgmAudioElement,
} from "../../src/warp-flower-gabor-search/WarpFlowerGaborSearchBgm";

function sequence(values: number[]): () => number {
  let i = 0;
  return () => values[Math.min(i++, values.length - 1)];
}

/** `createBgmPlayer`からの操作を記録する、`HTMLAudioElement`の偽物。 */
function createFakeAudio() {
  const listeners: Record<string, Array<() => void>> = { ended: [], error: [], timeupdate: [] };
  const audio: Omit<BgmAudioElement, "paused"> & { paused: boolean; fireEnded(): void; fireError(): void; playCalls: number; failNextPlay: boolean } = {
    src: "", volume: 0, currentTime: 0, duration: NaN, paused: true, playCalls: 0, failNextPlay: false,
    play() {
      this.playCalls += 1;
      this.paused = false;
      if (this.failNextPlay) { this.failNextPlay = false; return Promise.reject(new Error("blocked")); }
      return Promise.resolve();
    },
    pause() { this.paused = true; },
    load() {},
    addEventListener(type, listener) { listeners[type].push(listener); },
    removeEventListener(type, listener) {
      listeners[type] = listeners[type].filter((l) => l !== listener);
    },
    fireEnded() { for (const l of [...listeners.ended]) l(); },
    fireError() { for (const l of [...listeners.error]) l(); },
  };
  return audio;
}

describe("ワープ × Flower × GABOR探し BGM：純粋関数", () => {
  it("shuffleTracks: contains every track exactly once, and the first track never repeats the previous one", () => {
    const list = [...BGM_TRACK_NAMES];
    for (let trial = 0; trial < 30; trial++) {
      const last = trial === 0 ? undefined : list[trial % list.length];
      const shuffled = shuffleTracks(list, last, () => (trial * 0.137) % 1);
      expect(shuffled).toHaveLength(list.length);
      expect(new Set(shuffled)).toEqual(new Set(list));
      if (last !== undefined) expect(shuffled[0]).not.toBe(last);
    }
  });

  it("bgmTrackUrl: builds the URL from BASE_URL", () => {
    expect(bgmTrackUrl("bgm-01.mp3")).toBe(`${import.meta.env.BASE_URL}bgm/bgm-01.mp3`);
  });
});

describe("ワープ × Flower × GABOR探し BGM：プレーヤー(偽のAudioで)", () => {
  it("advances to the next track on 'ended', and reshuffles (without repeating) once all 2 have played", () => {
    const audio = createFakeAudio();
    const random = sequence(Array.from({ length: 50 }, (_, i) => (i * 0.233) % 1));
    const player = createBgmPlayer({ createAudio: () => audio, random });
    player.start();
    const firstSrc = audio.src;
    expect(firstSrc).toContain("bgm-");
    const seenSrcs = new Set([firstSrc]);
    for (let i = 0; i < 1; i++) {
      audio.fireEnded();
      seenSrcs.add(audio.src);
    }
    expect(seenSrcs.size).toBe(2); // 2曲すべてが1巡した
    const lastOfFirstRound = audio.src;
    audio.fireEnded(); // 3回目 = 新しいシャッフルの先頭
    expect(audio.src).not.toBe(lastOfFirstRound); // 直前の曲が連続しない
  });

  it("skips to the next track on 'error', and does not throw even if every track errors", () => {
    const audio = createFakeAudio();
    const player = createBgmPlayer({ createAudio: () => audio, tracks: ["a.mp3", "b.mp3", "c.mp3"] });
    player.start();
    expect(() => { for (let i = 0; i < 20; i++) audio.fireError(); }).not.toThrow();
  });

  it("flips to the 'tap to play' state when play() is blocked, and retrying calls play() again without looping on its own", () => {
    const audio = createFakeAudio();
    let blockedCount = 0;
    const player = createBgmPlayer({ createAudio: () => audio, onAutoplayBlocked: () => { blockedCount += 1; } });
    audio.failNextPlay = true;
    player.start();
    return Promise.resolve().then(() => {
      expect(blockedCount).toBe(1);
      const playsBefore = audio.playCalls;
      player.resume();
      expect(audio.playCalls).toBe(playsBefore + 1);
      expect(blockedCount).toBe(1); // 押すまでは勝手にやり直さない
    });
  });

  it("pause()/resume() do not touch currentTime (resumes from where it left off)", () => {
    const audio = createFakeAudio();
    const player = createBgmPlayer({ createAudio: () => audio });
    player.start();
    audio.currentTime = 42;
    player.pause();
    expect(audio.paused).toBe(true);
    expect(audio.currentTime).toBe(42);
    player.resume();
    expect(audio.paused).toBe(false);
    expect(audio.currentTime).toBe(42);
  });

  it("setEnabled(false) does not throw while fading, and destroy() stops immediately and clears src", () => {
    const audio = createFakeAudio();
    const player = createBgmPlayer({ createAudio: () => audio });
    player.start();
    expect(() => player.setEnabled(false)).not.toThrow();
    player.destroy();
    expect(audio.src).toBe("");
    expect(audio.paused).toBe(true);
  });
});
