import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { DEFAULT_ACCENT, DEFAULT_THEME, type AccentMode, type ThemeMode } from "@siftleaf/shared";

export interface AppearanceContextValue {
  theme: ThemeMode;
  accent: AccentMode;
  setTheme: (theme: ThemeMode) => void;
  setAccent: (accent: AccentMode) => void;
}

const AppearanceContext = createContext<AppearanceContextValue | null>(null);

export function applyAppearance(theme: ThemeMode, accent: AccentMode): void {
  if (typeof document === "undefined") return;
  document.documentElement.setAttribute("data-theme", theme);
  document.documentElement.setAttribute("data-accent", accent);
}

export interface AppearanceProviderProps {
  initialTheme?: ThemeMode;
  initialAccent?: AccentMode;
  children: ReactNode;
}

export function AppearanceProvider({
  initialTheme = DEFAULT_THEME,
  initialAccent = DEFAULT_ACCENT,
  children,
}: AppearanceProviderProps) {
  const [theme, setThemeState] = useState<ThemeMode>(initialTheme);
  const [accent, setAccentState] = useState<AccentMode>(initialAccent);

  useEffect(() => {
    applyAppearance(theme, accent);
  }, [theme, accent]);

  const setTheme = useCallback((next: ThemeMode) => {
    setThemeState(next);
  }, []);

  const setAccent = useCallback((next: AccentMode) => {
    setAccentState(next);
  }, []);

  const value = useMemo<AppearanceContextValue>(
    () => ({ theme, accent, setTheme, setAccent }),
    [theme, accent, setTheme, setAccent],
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
