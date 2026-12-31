import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  DEFAULT_ACCENT,
  DEFAULT_THEME,
  type AccentMode,
  type FontFamily,
  type ThemeMode,
} from "@siftleaf/shared";

export interface AppearanceContextValue {
  theme: ThemeMode;
  accent: AccentMode;
  fontFamily: FontFamily;
  fontSize: number;
  lineHeight: number;
  setTheme: (theme: ThemeMode) => void;
  setAccent: (accent: AccentMode) => void;
  setFontFamily: (font: FontFamily) => void;
  setFontSize: (size: number) => void;
  setLineHeight: (lineHeight: number) => void;
  resetToSystemTheme: () => void;
}

const AppearanceContext = createContext<AppearanceContextValue | null>(null);

function detectSystemTheme(): ThemeMode {
  if (typeof window !== "undefined" && typeof window.matchMedia === "function") {
    return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : DEFAULT_THEME;
  }
  return DEFAULT_THEME;
}

export function applyAppearance(
  theme: ThemeMode,
  accent: AccentMode,
  fontFamily: FontFamily = "sans",
  fontSize = 18,
  lineHeight = 1.8,
): void {
  if (typeof document === "undefined") return;
  document.documentElement.setAttribute("data-theme", theme);
  document.documentElement.setAttribute("data-accent", accent);
  document.documentElement.setAttribute("data-font", fontFamily);
  document.documentElement.style.setProperty("--reader-font-size", `${fontSize}px`);
  document.documentElement.style.setProperty("--reader-line-height", String(lineHeight));
}

export interface AppearanceProviderProps {
  initialTheme?: ThemeMode;
  initialAccent?: AccentMode;
  initialFontFamily?: FontFamily;
  initialFontSize?: number;
  initialLineHeight?: number;
  children: ReactNode;
}

export function AppearanceProvider({
  initialTheme,
  initialAccent = DEFAULT_ACCENT,
  initialFontFamily = "sans",
  initialFontSize = 18,
  initialLineHeight = 1.8,
  children,
}: AppearanceProviderProps) {
  const hasExplicitThemeRef = useRef(initialTheme !== undefined);
  const [theme, setThemeState] = useState<ThemeMode>(() => initialTheme ?? detectSystemTheme());
  const [accent, setAccentState] = useState<AccentMode>(initialAccent);
  const [fontFamily, setFontFamilyState] = useState<FontFamily>(initialFontFamily);
  const [fontSize, setFontSizeState] = useState<number>(initialFontSize);
  const [lineHeight, setLineHeightState] = useState<number>(initialLineHeight);

  useEffect(() => {
    applyAppearance(theme, accent, fontFamily, fontSize, lineHeight);
  }, [theme, accent, fontFamily, fontSize, lineHeight]);

  useEffect(() => {
    if (hasExplicitThemeRef.current) return;
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") return;
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const onChange = (e: MediaQueryListEvent) => {
      if (!hasExplicitThemeRef.current) {
        setThemeState(e.matches ? "dark" : "light");
      }
    };
    mq.addEventListener?.("change", onChange);
    return () => mq.removeEventListener?.("change", onChange);
  }, []);

  const setTheme = useCallback((next: ThemeMode) => {
    hasExplicitThemeRef.current = true;
    setThemeState(next);
  }, []);

  const setAccent = useCallback((next: AccentMode) => {
    setAccentState(next);
  }, []);

  const setFontFamily = useCallback((next: FontFamily) => {
    setFontFamilyState(next);
  }, []);

  const setFontSize = useCallback((next: number) => {
    const clamped = Math.max(14, Math.min(28, Math.round(next)));
    setFontSizeState(clamped);
  }, []);

  const setLineHeight = useCallback((next: number) => {
    const clamped = Math.max(1.4, Math.min(2.2, Number(next.toFixed(1))));
    setLineHeightState(clamped);
  }, []);

  const resetToSystemTheme = useCallback(() => {
    hasExplicitThemeRef.current = false;
    setThemeState(detectSystemTheme());
    setAccentState(DEFAULT_ACCENT);
  }, []);

  const value = useMemo<AppearanceContextValue>(
    () => ({
      theme,
      accent,
      fontFamily,
      fontSize,
      lineHeight,
      setTheme,
      setAccent,
      setFontFamily,
      setFontSize,
      setLineHeight,
      resetToSystemTheme,
    }),
    [
      theme,
      accent,
      fontFamily,
      fontSize,
      lineHeight,
      setTheme,
      setAccent,
      setFontFamily,
      setFontSize,
      setLineHeight,
      resetToSystemTheme,
    ],
  );

  return <AppearanceContext.Provider value={value}>{children}</AppearanceContext.Provider>;
}

export function useAppearance(): AppearanceContextValue {
  const ctx = useContext(AppearanceContext);
  if (!ctx) {
    throw new Error("useAppearance must be used within AppearanceProvider");
  }
  return ctx;
}
