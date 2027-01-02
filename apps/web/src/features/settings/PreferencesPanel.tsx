import { useState } from "react";
import {
  ACCENT_MODES,
  THEME_MODES,
  type AccentMode,
  type FontFamily,
  type HighlightColorDefinition,
  type ReadingMode,
  type ThemeMode,
  type UpdatePreferencesInput,
  type UserPreferences,
} from "@siftleaf/shared";
import { useAppearance } from "../../design-system/theme";

export interface PreferencesPanelProps {
  preferences: UserPreferences;
  onUpdate: (patch: UpdatePreferencesInput) => void;
}

const THEME_LABELS: Record<ThemeMode, string> = {
  system: "跟隨系統",
  light: "淺色",
  dark: "深色",
  sepia: "暖紙",
};

const ACCENT_LABELS: Record<AccentMode, string> = {
  blue: "沉穩藍",
  amber: "暖琥珀",
  sage: "鼠尾草綠",
  mono: "極簡中性",
};

const FONT_OPTIONS: Array<{ value: FontFamily; label: string }> = [
  { value: "sans", label: "無襯線（預設）" },
  { value: "serif", label: "明體／襯線" },
];

const READING_MODE_OPTIONS: Array<{ value: ReadingMode; label: string }> = [
  { value: "paginated", label: "分頁模式" },
  { value: "scrolled", label: "連續捲動" },
];

export function PreferencesPanel({ preferences, onUpdate }: PreferencesPanelProps) {
  const { setTheme, setAccent, setFontFamily } = useAppearance();
  const [paletteDraft, setPaletteDraft] = useState<HighlightColorDefinition[]>(() =>
    [...preferences.highlightPalette].sort((a, b) => a.order - b.order),
  );

  const handleThemeChange = (next: ThemeMode) => {
    setTheme(next);
    onUpdate({ theme: next });
  };

  const handleAccentChange = (next: AccentMode) => {
    setAccent(next);
    onUpdate({ accentColor: next });
  };

  const handleFontChange = (next: FontFamily) => {
    setFontFamily(next);
    onUpdate({ fontFamily: next });
  };

  const handleLabelChange = (key: HighlightColorDefinition["key"], nextLabel: string) => {
    setPaletteDraft((prev) =>
      prev.map((item) => (item.key === key ? { ...item, label: nextLabel } : item)),
    );
  };

  const commitPalette = (items: HighlightColorDefinition[]) => {
    const normalized = items.map((item, idx) => ({
      ...item,
      label: item.label.trim() || item.key,
      order: idx,
    }));
    setPaletteDraft(normalized);
    onUpdate({ highlightPalette: normalized });
  };

  const moveItem = (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= paletteDraft.length) return;
    const copy = [...paletteDraft];
    const current = copy[index];
    const swapped = copy[target];
    if (!current || !swapped) return;
    copy[index] = swapped;
    copy[target] = current;
    commitPalette(copy);
  };

  return (
    <section
      className="space-y-6 p-6 border"
      style={{
        backgroundColor: "var(--bg-surface)",
        borderColor: "var(--border-subtle)",
        borderRadius: "var(--radius-md)",
      }}
    >
      <div>
        <h2 className="text-base font-semibold mb-3">閱讀主題</h2>
        <div className="flex flex-wrap gap-2">
          {THEME_MODES.map((mode) => (
            <button
              key={mode}
              type="button"
              onClick={() => handleThemeChange(mode)}
              className="inline-flex items-center gap-2 px-3 py-1.5 text-xs font-medium border cursor-pointer transition-colors"
              style={{
                borderRadius: "var(--radius-sm)",
                borderColor:
                  preferences.theme === mode ? "var(--accent-primary)" : "var(--border-subtle)",
                backgroundColor:
                  preferences.theme === mode ? "var(--accent-subtle)" : "var(--bg-elevated)",
                color: preferences.theme === mode ? "var(--accent-primary)" : "var(--text-primary)",
              }}
            >
              <span
                className="w-3.5 h-3.5 rounded-full border shrink-0"
                style={{
                  background: `var(--swatch-theme-${mode})`,
                  borderColor: "var(--border-strong)",
                }}
                aria-hidden="true"
              />
              {THEME_LABELS[mode]}
            </button>
          ))}
        </div>
      </div>

      <div>
        <h2 className="text-base font-semibold mb-3">主強調色</h2>
        <div className="flex flex-wrap gap-2">
          {ACCENT_MODES.map((mode) => (
            <button
              key={mode}
              type="button"
              onClick={() => handleAccentChange(mode)}
              className="inline-flex items-center gap-2 px-3 py-1.5 text-xs font-medium border cursor-pointer transition-colors"
              style={{
                borderRadius: "var(--radius-sm)",
                borderColor:
                  preferences.accentColor === mode
                    ? "var(--accent-primary)"
                    : "var(--border-subtle)",
                backgroundColor:
                  preferences.accentColor === mode ? "var(--accent-subtle)" : "var(--bg-elevated)",
                color:
                  preferences.accentColor === mode
                    ? "var(--accent-primary)"
                    : "var(--text-primary)",
              }}
            >
              <span
                className="w-3 h-3 rounded-full shrink-0"
                style={{ backgroundColor: `var(--swatch-accent-${mode})` }}
                aria-hidden="true"
              />
              {ACCENT_LABELS[mode]}
            </button>
          ))}
        </div>
      </div>

      <div>
        <h2 className="text-base font-semibold mb-3">閱讀字體</h2>
        <div className="flex gap-2 mb-3">
          {FONT_OPTIONS.map((opt) => (
            <button
              key={opt.value}
              type="button"
              onClick={() => handleFontChange(opt.value)}
              className="px-3 py-1.5 text-xs font-medium border cursor-pointer"
              style={{
                borderRadius: "var(--radius-sm)",
                borderColor:
                  preferences.fontFamily === opt.value
                    ? "var(--accent-primary)"
                    : "var(--border-subtle)",
                backgroundColor:
                  preferences.fontFamily === opt.value
                    ? "var(--accent-subtle)"
                    : "var(--bg-elevated)",
                color:
                  preferences.fontFamily === opt.value
                    ? "var(--accent-primary)"
                    : "var(--text-primary)",
              }}
            >
              {opt.label}
            </button>
          ))}
        </div>
        <p
          data-testid="font-preview-sample"
          className="p-3 border text-sm leading-relaxed"
          style={{
            backgroundColor: "var(--bg-canvas)",
            borderColor: "var(--border-subtle)",
            borderRadius: "var(--radius-sm)",
            fontFamily: "var(--reader-font-family)",
          }}
        >
          字體預覽：Siftleaf 讓你專注閱讀每一段洞見，並無縫沉澱至 Obsidian 知識庫。
        </p>
      </div>

      <div>
        <h2 className="text-base font-semibold mb-3">預設閱讀模式</h2>
        <div className="flex gap-2">
          {READING_MODE_OPTIONS.map((opt) => (
            <button
              key={opt.value}
              type="button"
              onClick={() => onUpdate({ readingMode: opt.value })}
              className="px-3 py-1.5 text-xs font-medium border cursor-pointer"
              style={{
                borderRadius: "var(--radius-sm)",
                borderColor:
                  preferences.readingMode === opt.value
                    ? "var(--accent-primary)"
                    : "var(--border-subtle)",
                backgroundColor:
                  preferences.readingMode === opt.value
                    ? "var(--accent-subtle)"
                    : "var(--bg-elevated)",
                color:
                  preferences.readingMode === opt.value
                    ? "var(--accent-primary)"
                    : "var(--text-primary)",
              }}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      <div>
        <h2 className="text-base font-semibold mb-3">5 色語意螢光筆</h2>
        <ul className="space-y-2">
          {paletteDraft.map((item, idx) => (
            <li
              key={item.key}
              className="flex items-center gap-2 p-2 border"
              style={{
                backgroundColor: "var(--bg-elevated)",
                borderColor: "var(--border-subtle)",
                borderRadius: "var(--radius-sm)",
              }}
            >
              <span
                className="w-3 h-3 rounded-full shrink-0"
                style={{ backgroundColor: `var(--hl-${item.key}-edge)` }}
                aria-hidden="true"
              />
              <input
                type="text"
                aria-label={`螢光筆名稱 ${item.key}`}
                value={item.label}
                onChange={(e) => handleLabelChange(item.key, e.target.value)}
                onBlur={() => commitPalette(paletteDraft)}
                className="flex-1 px-2 py-1 text-sm border"
                style={{
                  backgroundColor: "var(--bg-subtle)",
                  borderColor: "var(--border-subtle)",
                  color: "var(--text-primary)",
                  borderRadius: "var(--radius-sm)",
                }}
              />
              <button
                type="button"
                aria-label={`上移 ${item.key}`}
                disabled={idx === 0}
                onClick={() => moveItem(idx, -1)}
                className="px-2 py-1 text-xs border cursor-pointer disabled:opacity-40"
                style={{
                  borderColor: "var(--border-subtle)",
                  borderRadius: "var(--radius-sm)",
                }}
              >
                ↑
              </button>
              <button
                type="button"
                aria-label={`下移 ${item.key}`}
                disabled={idx === paletteDraft.length - 1}
                onClick={() => moveItem(idx, 1)}
                className="px-2 py-1 text-xs border cursor-pointer disabled:opacity-40"
                style={{
                  borderColor: "var(--border-subtle)",
                  borderRadius: "var(--radius-sm)",
                }}
              >
                ↓
              </button>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
