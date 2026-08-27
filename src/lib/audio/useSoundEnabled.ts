"use client";

import { useCallback, useSyncExternalStore } from "react";
import { isSoundEnabled, setSoundEnabled, subscribeSoundEnabled } from "./sounds";

/**
 * Client hook for the "sounds on/off" preference (requirement 8bis.4).
 *
 * The durable source of truth is localStorage (managed by the framework-agnostic sound module).
 * We read it via `useSyncExternalStore` — the SSR-safe pattern for external stores: the server
 * snapshot is the default (ON), and the client snapshot reads localStorage, so there's no
 * hydration mismatch and no setState-in-effect. Changes made anywhere (e.g. this toggle) notify
 * subscribers, re-rendering every consumer.
 */
export function useSoundEnabled(): {
  enabled: boolean;
  setEnabled: (value: boolean) => void;
  toggle: () => void;
} {
  const enabled = useSyncExternalStore(
    subscribeSoundEnabled,
    isSoundEnabled,
    () => true, // server snapshot: sounds default to enabled
  );

  const setEnabled = useCallback((value: boolean) => setSoundEnabled(value), []);
  const toggle = useCallback(() => setSoundEnabled(!isSoundEnabled()), []);

  return { enabled, setEnabled, toggle };
}
