import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  isSoundEnabled,
  playPeriodCompleteSound,
  playStreakBreakSound,
  playStreakIncreaseSound,
  playTaskCompleteSound,
  playThresholdReachedSound,
  setSoundEnabled,
  SOUND_STORAGE_KEY,
} from "../sounds";

/**
 * These tests can't "hear" anything, so instead they verify the synthesis pipeline actually
 * runs: they install a fake Web Audio `AudioContext` and assert each cue creates oscillators
 * (i.e. schedules tones) — and, importantly, that muting via the preference short-circuits so
 * no oscillator is ever created. They also confirm the module never throws when audio is
 * unavailable (no AudioContext at all).
 */

// --- Fake Web Audio graph -----------------------------------------------------

function makeParam() {
  return {
    value: 0,
    setValueAtTime: vi.fn(),
    exponentialRampToValueAtTime: vi.fn(),
    linearRampToValueAtTime: vi.fn(),
  };
}

let createdOscillators = 0;
let createdDelays = 0;

function makeNode() {
  // connect() returns its argument so `a.connect(b).connect(c)` chains like the real API.
  return { connect: vi.fn((node?: unknown) => node) };
}

class FakeAudioContext {
  currentTime = 0;
  state: "running" | "suspended" = "running";
  destination = makeNode();
  resume = vi.fn(() => Promise.resolve());

  createOscillator() {
    createdOscillators += 1;
    return {
      type: "sine",
      frequency: makeParam(),
      connect: vi.fn((node?: unknown) => node),
      start: vi.fn(),
      stop: vi.fn(),
    };
  }

  createGain() {
    return { gain: makeParam(), connect: vi.fn((node?: unknown) => node) };
  }

  createDelay() {
    createdDelays += 1;
    return { delayTime: makeParam(), connect: vi.fn((node?: unknown) => node) };
  }
}

// --- Minimal localStorage stub ------------------------------------------------

function installLocalStorage() {
  const store = new Map<string, string>();
  (globalThis as { localStorage?: Storage }).localStorage = {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
    removeItem: (k: string) => void store.delete(k),
    clear: () => store.clear(),
    key: () => null,
    length: 0,
  } as Storage;
}

const CUES = [
  playTaskCompleteSound,
  playPeriodCompleteSound,
  playStreakIncreaseSound,
  playStreakBreakSound,
  playThresholdReachedSound,
];

beforeEach(() => {
  createdOscillators = 0;
  createdDelays = 0;
  installLocalStorage();
  (globalThis as { AudioContext?: typeof AudioContext }).AudioContext =
    FakeAudioContext as unknown as typeof AudioContext;
});

afterEach(() => {
  delete (globalThis as { AudioContext?: unknown }).AudioContext;
  delete (globalThis as { localStorage?: unknown }).localStorage;
});

describe("reward sounds (requirement 8bis.4)", () => {
  it("each cue creates at least one oscillator when sounds are enabled", () => {
    for (const cue of CUES) {
      createdOscillators = 0;
      cue();
      expect(createdOscillators).toBeGreaterThan(0);
    }
  });

  it("the threshold cue builds a DelayNode for its spatial tail", () => {
    playThresholdReachedSound();
    expect(createdDelays).toBeGreaterThan(0);
  });

  it("the period cue arpeggiates three notes", () => {
    playPeriodCompleteSound();
    expect(createdOscillators).toBe(3);
  });

  it("does NOT create any oscillator when sounds are muted", () => {
    setSoundEnabled(false);
    expect(isSoundEnabled()).toBe(false);
    for (const cue of CUES) cue();
    expect(createdOscillators).toBe(0);
  });

  it("re-enabling the preference restores playback", () => {
    setSoundEnabled(false);
    setSoundEnabled(true);
    playTaskCompleteSound();
    expect(createdOscillators).toBeGreaterThan(0);
  });

  it("never throws when the browser provides no AudioContext", () => {
    delete (globalThis as { AudioContext?: unknown }).AudioContext;
    localStorage.removeItem(SOUND_STORAGE_KEY);
    expect(() => CUES.forEach((cue) => cue())).not.toThrow();
  });
});
