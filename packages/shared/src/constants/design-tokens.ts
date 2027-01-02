export const THEME_MODES = ["system", "light", "dark", "sepia"] as const;
export type ThemeMode = (typeof THEME_MODES)[number];
export const DEFAULT_THEME: ThemeMode = "system";

export const ACCENT_MODES = ["blue", "amber", "sage", "mono"] as const;
export type AccentMode = (typeof ACCENT_MODES)[number];
export const DEFAULT_ACCENT: AccentMode = "sage";

export const HIGHLIGHT_COLOR_KEYS = ["yellow", "blue", "green", "purple", "coral"] as const;
export type HighlightColorKey = (typeof HIGHLIGHT_COLOR_KEYS)[number];

export interface HighlightColorDefinition {
  key: HighlightColorKey;
  label: string;
  order: number;
}

export const DEFAULT_HIGHLIGHT_PALETTE: readonly HighlightColorDefinition[] = [
  { key: "yellow", label: "核心觀點", order: 0 },
  { key: "blue", label: "行動清單", order: 1 },
  { key: "green", label: "金句／案例", order: 2 },
  { key: "purple", label: "疑問／反思", order: 3 },
  { key: "coral", label: "重要警訊", order: 4 },
] as const;
