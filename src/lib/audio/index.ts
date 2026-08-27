/** Barrel for the reward-sound module (requirement 8bis.4). */
export {
  playTaskCompleteSound,
  playPeriodCompleteSound,
  playStreakIncreaseSound,
  playStreakBreakSound,
  playThresholdReachedSound,
  isSoundEnabled,
  setSoundEnabled,
  SOUND_STORAGE_KEY,
} from "./sounds";
export { useSoundEnabled } from "./useSoundEnabled";
