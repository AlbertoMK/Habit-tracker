/**
 * Reward sounds (requirement 8bis.4).
 *
 * Every sound is synthesised PROGRAMMATICALLY with the Web Audio API (oscillators + a gain
 * envelope) — there are no audio files to ship, which keeps the app light for the Raspberry Pi
 * and avoids sample licensing (requirement 8bis.4).
 *
 * How the synthesis works (so the frequency/envelope numbers below aren't opaque):
 *  - An **oscillator** produces a raw tone at a given frequency and waveform (`sine` is pure and
 *    soft; `triangle` is slightly brighter/warmer with a few odd harmonics).
 *  - A **gain node** shapes the *volume envelope* over time. We start almost silent (0.0001 —
 *    not 0, because `exponentialRampToValueAtTime` cannot ramp to/from exactly 0), ramp up
 *    quickly (the *attack*), then ramp back down to near-silence (the *decay/release*). This
 *    "pluck/ding" envelope is what makes a bare oscillator sound like a pleasant chime instead
 *    of a harsh beep.
 *  - Frequencies are musical notes (Hz). Using notes from the same major scale/arpeggio keeps
 *    multi-note cues consonant (never dissonant / "error"-sounding), per requirement 8bis.4.
 *
 * The module is framework-agnostic (no React) and fully defensive: if the browser blocks audio
 * (no user gesture yet, autoplay policy, unsupported context) every call fails silently via
 * try/catch and NEVER throws into the UI.
 */

/** localStorage key persisting the user's sound on/off preference (requirement 8bis.4). */
export const SOUND_STORAGE_KEY = "habit.sound";
/** Stored value meaning "muted"; anything else (or absent) means sounds are on by default. */
const SOUND_OFF_VALUE = "off";
const SOUND_ON_VALUE = "on";

/** Musical note frequencies (Hz, equal temperament) used across the cues. */
const NOTE = {
  F4: 349.23,
  A4: 440.0,
  C5: 523.25,
  E5: 659.25,
  G5: 783.99,
  A5: 880.0,
  B5: 987.77,
  D6: 1174.66,
} as const;

/** Master ceiling for envelopes so cues stay gentle and never clip/startle. */
const DEFAULT_PEAK_GAIN = 0.14;
/** Attack time (seconds): how fast a note ramps up to its peak. Short = percussive "pluck". */
const ATTACK_SECONDS = 0.008;
/** Floor value for exponential ramps (can't be 0 with exponential ramps). */
const SILENCE = 0.0001;

// -----------------------------------------------------------------------------
// AudioContext singleton (lazy — created only after a user gesture, per browser
// autoplay rules) + sound on/off preference.
// -----------------------------------------------------------------------------

let audioContext: AudioContext | null = null;

/** Resolves the AudioContext constructor across browsers (Safari uses the webkit prefix). */
function resolveAudioContextCtor(): typeof AudioContext | null {
  if (typeof globalThis === "undefined") return null;
  const g = globalThis as typeof globalThis & {
    AudioContext?: typeof AudioContext;
    webkitAudioContext?: typeof AudioContext;
  };
  return g.AudioContext ?? g.webkitAudioContext ?? null;
}

/**
 * Lazily creates (and resumes) the shared AudioContext. Returns null when audio is unavailable
 * (SSR, unsupported browser, or construction blocked before a user gesture). Callers must treat
 * null as "just don't play a sound".
 */
function getAudioContext(): AudioContext | null {
  try {
    const Ctor = resolveAudioContextCtor();
    if (!Ctor) return null;
    if (!audioContext) audioContext = new Ctor();
    // Browsers start the context "suspended" until a user gesture; resume() is a no-op if
    // already running and safe to call repeatedly.
    if (audioContext.state === "suspended") void audioContext.resume();
    return audioContext;
  } catch {
    return null;
  }
}

/** Whether reward sounds are enabled. Defaults to ON; only an explicit "off" mutes them. */
export function isSoundEnabled(): boolean {
  try {
    if (typeof localStorage === "undefined") return true;
    return localStorage.getItem(SOUND_STORAGE_KEY) !== SOUND_OFF_VALUE;
  } catch {
    return true;
  }
}

/** Subscribers notified when the sound preference changes (used by {@link useSoundEnabled}). */
const soundPreferenceListeners = new Set<() => void>();

/**
 * Subscribes to sound-preference changes. Returns an unsubscribe function. Framework-agnostic so
 * React can wire it into `useSyncExternalStore` (the SSR-safe way to read this external store).
 */
export function subscribeSoundEnabled(listener: () => void): () => void {
  soundPreferenceListeners.add(listener);
  return () => soundPreferenceListeners.delete(listener);
}

/** Persists the user's sound preference (requirement 8bis.4) and notifies subscribers. */
export function setSoundEnabled(enabled: boolean): void {
  try {
    if (typeof localStorage !== "undefined") {
      localStorage.setItem(SOUND_STORAGE_KEY, enabled ? SOUND_ON_VALUE : SOUND_OFF_VALUE);
    }
  } catch {
    /* storage may be unavailable (private mode); preference simply won't persist. */
  }
  for (const listener of soundPreferenceListeners) listener();
}

// -----------------------------------------------------------------------------
// Low-level tone synthesis
// -----------------------------------------------------------------------------

interface ToneSpec {
  /** Waveform: `sine` (pure/soft) or `triangle` (a touch brighter). */
  type: OscillatorType;
  /** Starting frequency in Hz. */
  startFreq: number;
  /** Optional target frequency for a glide (pitch sweep) over the note's duration. */
  endFreq?: number;
  /** When to start, relative to ctx.currentTime, in seconds. */
  offset: number;
  /** Total note length in seconds (attack + decay). */
  duration: number;
  /** Peak volume for this note (0–1). @default DEFAULT_PEAK_GAIN */
  peakGain?: number;
  /** Node to connect into instead of ctx.destination (e.g. a delay send for reverb). */
  destination?: AudioNode;
}

/**
 * Schedules a single enveloped note on the shared context. Builds osc → gain → destination,
 * applies the attack/decay envelope, optionally sweeps the pitch, and cleans itself up on stop.
 */
function scheduleTone(ctx: AudioContext, spec: ToneSpec): void {
  const { type, startFreq, endFreq, offset, duration, peakGain = DEFAULT_PEAK_GAIN } = spec;
  const start = ctx.currentTime + offset;
  const end = start + duration;

  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;

  // Pitch: constant, or an exponential glide (sounds smoother than a linear one) if endFreq set.
  osc.frequency.setValueAtTime(startFreq, start);
  if (endFreq != null) {
    osc.frequency.exponentialRampToValueAtTime(endFreq, end);
  }

  // Volume envelope: near-silent → quick attack to peak → exponential decay back to silence.
  gain.gain.setValueAtTime(SILENCE, start);
  gain.gain.exponentialRampToValueAtTime(peakGain, start + ATTACK_SECONDS);
  gain.gain.exponentialRampToValueAtTime(SILENCE, end);

  osc.connect(gain).connect(spec.destination ?? ctx.destination);
  osc.start(start);
  osc.stop(end + 0.02);
}

/** Runs `play` against the shared context, guarding for availability and the mute preference. */
function withAudio(play: (ctx: AudioContext) => void): void {
  if (!isSoundEnabled()) return;
  const ctx = getAudioContext();
  if (!ctx) return;
  try {
    play(ctx);
  } catch {
    /* Never let an audio hiccup surface as a UI error. */
  }
}

// -----------------------------------------------------------------------------
// The 5 reward cues (requirement 8bis.4)
// -----------------------------------------------------------------------------

/**
 * (1) Task completed — a soft, short "pop": a single sine note sweeping ~600→900 Hz over ~80 ms.
 * The rising glide + tiny duration reads as an immediate, non-intrusive "tick done".
 */
export function playTaskCompleteSound(): void {
  withAudio((ctx) => {
    scheduleTone(ctx, {
      type: "sine",
      startFreq: 600,
      endFreq: 900,
      offset: 0,
      duration: 0.08,
      peakGain: 0.12,
    });
  });
}

/**
 * (2) Habit period completed — a brighter, more notable ascending chime: a C-major arpeggio
 * (C5–E5–G5) on a triangle wave, notes staggered so they arpeggiate upward. Clearly bigger than
 * the single-note task pop.
 */
export function playPeriodCompleteSound(): void {
  withAudio((ctx) => {
    const notes = [NOTE.C5, NOTE.E5, NOTE.G5];
    const step = 0.09; // seconds between successive notes → an audible upward run
    notes.forEach((freq, i) => {
      scheduleTone(ctx, {
        type: "triangle",
        startFreq: freq,
        offset: i * step,
        duration: 0.22,
        peakGain: 0.13,
      });
    });
  });
}

/**
 * (3) Streak increased — a short, bright ascending "ding": two quick rising sine notes
 * (A5 → D6). Fast and sparkly to feel rewarding as the counter ticks up.
 */
export function playStreakIncreaseSound(): void {
  withAudio((ctx) => {
    scheduleTone(ctx, { type: "sine", startFreq: NOTE.A5, offset: 0, duration: 0.1, peakGain: 0.12 });
    scheduleTone(ctx, { type: "sine", startFreq: NOTE.D6, offset: 0.07, duration: 0.14, peakGain: 0.13 });
  });
}

/**
 * (4) Streak broken — a GENTLE descending pair of notes (A4 → F4, a consonant major-third fall)
 * on a sine wave, with low gain and a long, soft decay. Consonant + quiet by design so it reads
 * as a kind "oh well", never an error/alarm (requirement 8bis.4: no dissonance, not punitive).
 */
export function playStreakBreakSound(): void {
  withAudio((ctx) => {
    // Low peak gain + long duration = a soft, slowly-fading tone rather than an abrupt beep.
    scheduleTone(ctx, { type: "sine", startFreq: NOTE.A4, offset: 0, duration: 0.34, peakGain: 0.07 });
    scheduleTone(ctx, { type: "sine", startFreq: NOTE.F4, offset: 0.16, duration: 0.42, peakGain: 0.06 });
  });
}

/**
 * (5) Numeric threshold reached — a "rewarded" double chime with a sense of space: two rising
 * notes (E5 → B5) fed through a DelayNode with light feedback, producing short echoes (a cheap
 * reverb-like tail). Richer and more satisfying than the plain task pop, per requirement 8bis.4.
 */
export function playThresholdReachedSound(): void {
  withAudio((ctx) => {
    // Delay + feedback: the "wet" send echoes each note a few times, decaying via feedbackGain.
    const delay = ctx.createDelay();
    delay.delayTime.value = 0.12; // 120 ms between echoes → a gentle "ping ... ping" tail
    const feedback = ctx.createGain();
    feedback.gain.value = 0.32; // <1 so echoes fade out instead of building up forever
    const wet = ctx.createGain();
    wet.gain.value = 0.5; // how much of the echoed signal reaches the output
    delay.connect(feedback).connect(delay); // feedback loop
    delay.connect(wet).connect(ctx.destination);

    // Each note plays dry (straight to output) AND into the delay send for the spatial tail.
    scheduleTone(ctx, { type: "triangle", startFreq: NOTE.E5, offset: 0, duration: 0.16, peakGain: 0.12 });
    scheduleTone(ctx, { type: "triangle", startFreq: NOTE.E5, offset: 0, duration: 0.16, peakGain: 0.1, destination: delay });
    scheduleTone(ctx, { type: "triangle", startFreq: NOTE.B5, offset: 0.13, duration: 0.24, peakGain: 0.13 });
    scheduleTone(ctx, { type: "triangle", startFreq: NOTE.B5, offset: 0.13, duration: 0.24, peakGain: 0.11, destination: delay });
  });
}
