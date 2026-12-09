import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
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
  setTheme: (theme: ThemeMode) => void;
  setAccent: (accent: AccentMode) => void;
  setFontFamily: (font: FontFamily) => void;
}

const AppearanceContext = createContext<AppearanceContextValue | null>(null);

export function applyAppearance(
  theme: ThemeMode,
  accent: AccentMode,
  fontFamily: FontFamily = "sans",
): void {
  if (typeof document === "undefined") return;
  document.documentElement.setAttribute("data-theme", theme);
  document.documentElement.setAttribute("data-accent", accent);
  document.documentElement.setAttribute("data-font", fontFamily);
}

export interface AppearanceProviderProps {
  initialTheme?: ThemeMode;
  initialAccent?: AccentMode;
  initialFontFamily?: FontFamily;
  children: ReactNode;
}

export function AppearanceProvider({
  initialTheme = DEFAULT_THEME,
  initialAccent = DEFAULT_ACCENT,
  initialFontFamily = "sans",
  children,
}: AppearanceProviderProps) {
  const [theme, setThemeState] = useState<ThemeMode>(initialTheme);
  const [accent, setAccentState] = useState<AccentMode>(initialAccent);
  const [fontFamily, setFontFamilyState] = useState<FontFamily>(initialFontFamily);

  useEffect(() => {
    applyAppearance(theme, accent, fontFamily);
  }, [theme, accent, fontFamily]);

  const setTheme = useCallback((next: ThemeMode) => {
    setThemeState(next);
  }, []);

  const setAccent = useCallback((next: AccentMode) => {
    setAccentState(next);
  }, []);

  const setFontFamily = useCallback((next: FontFamily) => {
    setFontFamilyState(next);
  }, []);

  const value = useMemo<AppearanceContextValue>(
    () => ({ theme, accent, fontFamily, setTheme, setAccent, setFontFamily }),
    [theme, accent, fontFamily, setTheme, setAccent, setFontFamily],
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
