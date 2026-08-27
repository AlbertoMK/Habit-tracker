"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";

/**
 * Theme mode. Only light/dark are persisted; the initial default before any
 * user choice falls back to the OS preference (handled by {@link THEME_INIT_SCRIPT}).
 */
export type ThemeMode = "light" | "dark";

/** localStorage keys for persisted preferences. */
export const THEME_STORAGE_KEY = "habit.theme";
export const ACCENT_STORAGE_KEY = "habit.accent";
export const SECONDARY_STORAGE_KEY = "habit.secondary";

/** Default palette (must match the fallbacks in globals.css `:root`). */
export const DEFAULT_ACCENT = "#58cc02";
export const DEFAULT_SECONDARY = "#1cb0f6";

/**
 * A curated set of Duolingo-flavoured accent presets offered in settings.
 * Consumers (e.g. ColorPicker) can use these as quick swatches.
 */
export const ACCENT_PRESETS = [
  "#58cc02", // green
  "#1cb0f6", // blue
  "#ce82ff", // purple
  "#ff9600", // orange
  "#ff4b8b", // pink
  "#ffc800", // yellow
  "#2ec4b6", // teal
  "#ff4b4b", // red
] as const;

interface ThemeContextValue {
  /** Current resolved theme mode. */
  theme: ThemeMode;
  /** Primary accent colour (hex), parametrizable by the user. */
  accent: string;
  /** Secondary support colour (hex), parametrizable by the user. */
  secondary: string;
  /** Switch to a specific theme mode. */
  setTheme: (mode: ThemeMode) => void;
  /** Toggle between light and dark. */
  toggleTheme: () => void;
  /** Update the accent colour (persisted + applied live). */
  setAccent: (color: string) => void;
  /** Update the secondary colour (persisted + applied live). */
  setSecondary: (color: string) => void;
  /** Reset the palette back to the defaults. */
  resetPalette: () => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

/**
 * Inline script injected in <head> to apply the persisted theme + palette
 * BEFORE first paint, preventing a flash of the wrong theme (FOUC). It reads
 * localStorage and sets the `data-theme` attribute and palette CSS variables on
 * <html>. Kept dependency-free and defensive (wrapped in try/catch).
 */
export const THEME_INIT_SCRIPT = `
(function () {
  try {
    var d = document.documentElement;
    var t = localStorage.getItem('${THEME_STORAGE_KEY}');
    if (t !== 'light' && t !== 'dark') {
      t = window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
    }
    d.setAttribute('data-theme', t);
    var a = localStorage.getItem('${ACCENT_STORAGE_KEY}');
    if (a) d.style.setProperty('--accent', a);
    var s = localStorage.getItem('${SECONDARY_STORAGE_KEY}');
    if (s) d.style.setProperty('--secondary', s);
  } catch (e) {}
})();
`;

/**
 * Provides theme mode + parametrizable palette to the app and keeps them in
 * sync with <html> (attribute + CSS variables) and localStorage.
 *
 * The provider seeds its initial state from whatever {@link THEME_INIT_SCRIPT}
 * already applied to <html>, so client state matches the pre-painted DOM and no
 * flash occurs on hydration.
 */
export function ThemeProvider({ children }: { children: ReactNode }) {
  // CRITICAL: React requires the client's FIRST render (the one used to hydrate) to produce
  // markup identical to what the server rendered, or React discards and re-renders the whole
  // subtree client-side (a hydration error) — which is what happened here. Reading
  // document/localStorage in the initial useState() looked safe ("no theme-dependent markup"),
  // but it isn't: this state feeds `theme`/`accent`/`secondary` into `useTheme()`, and any
  // descendant (AppNav, SettingsForm, ...) that renders based on those values on its first
  // pass will mismatch the server's render (which always assumes the defaults, since it has
  // no access to the client's localStorage/data-theme attribute).
  //
  // Fix: the initial state is ALWAYS the same default on both server and client's first
  // render (matching what the server produced). Immediately after mount (useEffect, which
  // never runs during SSR or the hydration pass), we read what THEME_INIT_SCRIPT already
  // applied to <html> and sync state to it. Consumers see one extra render tick with the
  // default before the real value appears — imperceptible, and hydration-safe.
  const [theme, setThemeState] = useState<ThemeMode>("light");
  const [accent, setAccentState] = useState<string>(DEFAULT_ACCENT);
  const [secondary, setSecondaryState] = useState<string>(DEFAULT_SECONDARY);

  useEffect(() => {
    const current = document.documentElement.getAttribute("data-theme");
    if (current === "dark" || current === "light") setThemeState(current);
    try {
      const storedAccent = localStorage.getItem(ACCENT_STORAGE_KEY);
      if (storedAccent) setAccentState(storedAccent);
      const storedSecondary = localStorage.getItem(SECONDARY_STORAGE_KEY);
      if (storedSecondary) setSecondaryState(storedSecondary);
    } catch {
      /* storage may be unavailable (private mode); keep defaults. */
    }
  }, []);

  const setTheme = useCallback((mode: ThemeMode) => {
    setThemeState(mode);
    document.documentElement.setAttribute("data-theme", mode);
    try {
      localStorage.setItem(THEME_STORAGE_KEY, mode);
    } catch {
      /* storage may be unavailable (private mode); ignore. */
    }
  }, []);

  const toggleTheme = useCallback(() => {
    setTheme(theme === "dark" ? "light" : "dark");
  }, [theme, setTheme]);

  const setAccent = useCallback((color: string) => {
    setAccentState(color);
    document.documentElement.style.setProperty("--accent", color);
    try {
      localStorage.setItem(ACCENT_STORAGE_KEY, color);
    } catch {
      /* ignore */
    }
  }, []);

  const setSecondary = useCallback((color: string) => {
    setSecondaryState(color);
    document.documentElement.style.setProperty("--secondary", color);
    try {
      localStorage.setItem(SECONDARY_STORAGE_KEY, color);
    } catch {
      /* ignore */
    }
  }, []);

  const resetPalette = useCallback(() => {
    setAccent(DEFAULT_ACCENT);
    setSecondary(DEFAULT_SECONDARY);
  }, [setAccent, setSecondary]);

  const value = useMemo<ThemeContextValue>(
    () => ({
      theme,
      accent,
      secondary,
      setTheme,
      toggleTheme,
      setAccent,
      setSecondary,
      resetPalette,
    }),
    [theme, accent, secondary, setTheme, toggleTheme, setAccent, setSecondary, resetPalette],
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

/**
 * Access the theme context. Must be used within a {@link ThemeProvider}.
 * @throws if used outside a ThemeProvider.
 */
export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    throw new Error("useTheme must be used within a ThemeProvider");
  }
  return ctx;
}
