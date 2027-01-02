import {
  ACCENT_MODES,
  THEME_MODES,
  type AccentMode,
  type FontFamily,
  type ThemeMode,
  type UpdatePreferencesInput,
} from "@siftleaf/shared";

export interface LocalTypographySettings {
  contentWidth: "56ch" | "66ch" | "80ch" | "100%";
  paragraphGap: "0.75em" | "1.25em" | "1.75em";
  textAlign: "left" | "justify";
  letterSpacing: "0em" | "0.02em" | "0.05em";
}

export const DEFAULT_TYPOGRAPHY: LocalTypographySettings = {
  contentWidth: "66ch",
  paragraphGap: "1.25em",
  textAlign: "left",
  letterSpacing: "0.02em",
};

const APPEARANCE_THEME_LABELS: Record<ThemeMode, string> = {
  system: "跟隨系統",
  light: "淺色",
  dark: "深色",
  sepia: "暖紙",
};

const APPEARANCE_ACCENT_LABELS: Record<AccentMode, string> = {
  blue: "深海藍",
  amber: "暖琥珀",
  sage: "鼠尾草綠",
  mono: "極簡墨灰",
};

export interface ReaderAppearanceState {
  theme: ThemeMode;
  accentColor?: AccentMode;
  fontFamily: FontFamily;
  fontSize: number;
  lineHeight: number;
}

export interface ReaderAppearancePopoverProps {
  appearance: ReaderAppearanceState;
  typography: LocalTypographySettings;
  onUpdateAppearance: (patch: UpdatePreferencesInput) => void;
  onUpdateTypography: (patch: Partial<LocalTypographySettings>) => void;
  onClose: () => void;
}

/** Instant "Aa" appearance & typography settings popover for ReaderShell. */
export function ReaderAppearancePopover({
  appearance,
  typography,
  onUpdateAppearance,
  onUpdateTypography,
  onClose,
}: ReaderAppearancePopoverProps) {
  return (
    <>
      <div className="fixed inset-0 z-30" aria-hidden="true" onClick={onClose} />
      <div
        role="dialog"
        aria-label="閱讀外觀設定"
        className="absolute top-12 right-4 z-40 w-80 max-h-[80vh] overflow-y-auto p-5 border shadow-lg flex flex-col gap-4 text-xs"
        style={{
          backgroundColor: "var(--bg-elevated)",
          borderColor: "var(--border-strong)",
          borderRadius: "var(--radius-md)",
          fontFamily: "var(--font-ui)",
        }}
      >
        <div className="flex items-center justify-between">
          <span className="font-semibold">閱讀外觀</span>
          <div className="inline-flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => onUpdateTypography(DEFAULT_TYPOGRAPHY)}
              className="px-1.5 py-0.5 border cursor-pointer"
              style={{
                borderRadius: "var(--radius-sm)",
                borderColor: "var(--border-subtle)",
                color: "var(--text-secondary)",
              }}
            >
              重設排版
            </button>
            <button
              type="button"
              aria-label="關閉外觀設定"
              onClick={onClose}
              className="px-1.5 py-0.5 border cursor-pointer"
              style={{
                borderRadius: "var(--radius-sm)",
                borderColor: "var(--border-subtle)",
                color: "var(--text-secondary)",
              }}
            >
              關閉
            </button>
          </div>
        </div>

        {appearance.accentColor && (
          <div className="flex flex-col gap-2.5">
            <span className="block" style={{ color: "var(--text-secondary)" }}>
              強調色
            </span>
            <div className="flex items-center gap-3 py-0.5 pl-0.5">
              {ACCENT_MODES.map((acc) => (
                <button
                  key={acc}
                  type="button"
                  aria-label={`強調色 ${APPEARANCE_ACCENT_LABELS[acc]}`}
                  onClick={() => onUpdateAppearance({ accentColor: acc })}
                  className="w-6 h-6 rounded-full cursor-pointer border"
                  style={{
                    backgroundColor: `var(--swatch-accent-${acc})`,
                    borderColor: "var(--border-strong)",
                    outline:
                      appearance.accentColor === acc ? "2px solid var(--accent-primary)" : "none",
                    outlineOffset: "2px",
                  }}
                />
              ))}
            </div>
          </div>
        )}

        <div className="flex flex-col gap-2">
          <span className="block" style={{ color: "var(--text-secondary)" }}>
            主題
          </span>
          <div className="grid grid-cols-2 gap-2">
            {THEME_MODES.map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => onUpdateAppearance({ theme: mode })}
                className="inline-flex items-center justify-center gap-1.5 px-2 py-1.5 border cursor-pointer whitespace-nowrap"
                style={{
                  borderRadius: "var(--radius-sm)",
                  borderColor:
                    appearance.theme === mode ? "var(--accent-primary)" : "var(--border-subtle)",
                  backgroundColor:
                    appearance.theme === mode ? "var(--accent-subtle)" : "var(--bg-surface)",
                  color:
                    appearance.theme === mode ? "var(--accent-primary)" : "var(--text-primary)",
                }}
              >
                <span
                  className="w-2.5 h-2.5 rounded-full border shrink-0"
                  style={{
                    background: `var(--swatch-theme-${mode})`,
                    borderColor: "var(--border-strong)",
                  }}
                  aria-hidden="true"
                />
                {APPEARANCE_THEME_LABELS[mode]}
              </button>
            ))}
          </div>
        </div>

        <div
          className="flex flex-col gap-2 pt-4 border-t"
          style={{ borderColor: "var(--border-subtle)" }}
        >
          <span className="block" style={{ color: "var(--text-secondary)" }}>
            字體
          </span>
          <div className="grid grid-cols-2 gap-2">
            {(
              [
                ["sans", "無襯線"],
                ["serif", "明體"],
              ] as const
            ).map(([font, label]) => (
              <button
                key={font}
                type="button"
                onClick={() => onUpdateAppearance({ fontFamily: font })}
                className="px-2 py-1.5 border cursor-pointer"
                style={{
                  borderRadius: "var(--radius-sm)",
                  borderColor:
                    appearance.fontFamily === font
                      ? "var(--accent-primary)"
                      : "var(--border-subtle)",
                  backgroundColor:
                    appearance.fontFamily === font ? "var(--accent-subtle)" : "var(--bg-surface)",
                  color:
                    appearance.fontFamily === font
                      ? "var(--accent-primary)"
                      : "var(--text-primary)",
                }}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center justify-between">
          <span style={{ color: "var(--text-secondary)" }}>字級</span>
          <div className="inline-flex items-center gap-2">
            <button
              type="button"
              aria-label="縮小字級"
              disabled={appearance.fontSize <= 14}
              onClick={() =>
                onUpdateAppearance({ fontSize: Math.max(14, appearance.fontSize - 1) })
              }
              className="px-2 py-0.5 border cursor-pointer disabled:opacity-40"
              style={{ borderRadius: "var(--radius-sm)", borderColor: "var(--border-subtle)" }}
            >
              A−
            </button>
            <span className="w-10 text-center font-medium">{appearance.fontSize}px</span>
            <button
              type="button"
              aria-label="放大字級"
              disabled={appearance.fontSize >= 28}
              onClick={() =>
                onUpdateAppearance({ fontSize: Math.min(28, appearance.fontSize + 1) })
              }
              className="px-2 py-0.5 border cursor-pointer disabled:opacity-40"
              style={{ borderRadius: "var(--radius-sm)", borderColor: "var(--border-subtle)" }}
            >
              A+
            </button>
          </div>
        </div>

        <div className="flex items-center justify-between">
          <span style={{ color: "var(--text-secondary)" }}>行距</span>
          <div className="inline-flex items-center gap-2">
            <button
              type="button"
              aria-label="縮小行距"
              disabled={appearance.lineHeight <= 1.4}
              onClick={() =>
                onUpdateAppearance({
                  lineHeight: Math.max(1.4, Number((appearance.lineHeight - 0.1).toFixed(1))),
                })
              }
              className="px-2 py-0.5 border cursor-pointer disabled:opacity-40"
              style={{ borderRadius: "var(--radius-sm)", borderColor: "var(--border-subtle)" }}
            >
              −
            </button>
            <span className="w-10 text-center font-medium">{appearance.lineHeight.toFixed(1)}</span>
            <button
              type="button"
              aria-label="增加行距"
              disabled={appearance.lineHeight >= 2.2}
              onClick={() =>
                onUpdateAppearance({
                  lineHeight: Math.min(2.2, Number((appearance.lineHeight + 0.1).toFixed(1))),
                })
              }
              className="px-2 py-0.5 border cursor-pointer disabled:opacity-40"
              style={{ borderRadius: "var(--radius-sm)", borderColor: "var(--border-subtle)" }}
            >
              +
            </button>
          </div>
        </div>

        <div className="flex flex-col gap-2">
          <span className="block" style={{ color: "var(--text-secondary)" }}>
            欄寬
          </span>
          <div className="grid grid-cols-4 gap-1.5">
            {(
              [
                ["56ch", "窄"],
                ["66ch", "適中"],
                ["80ch", "寬"],
                ["100%", "全寬"],
              ] as const
            ).map(([w, label]) => (
              <button
                key={w}
                type="button"
                onClick={() => onUpdateTypography({ contentWidth: w })}
                className="px-1.5 py-1.5 border cursor-pointer"
                style={{
                  borderRadius: "var(--radius-sm)",
                  borderColor:
                    typography.contentWidth === w
                      ? "var(--accent-primary)"
                      : "var(--border-subtle)",
                  backgroundColor:
                    typography.contentWidth === w ? "var(--accent-subtle)" : "var(--bg-surface)",
                  color:
                    typography.contentWidth === w ? "var(--accent-primary)" : "var(--text-primary)",
                }}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-col gap-2">
          <span className="block" style={{ color: "var(--text-secondary)" }}>
            段落間距
          </span>
          <div className="grid grid-cols-3 gap-2">
            {(
              [
                ["0.75em", "緊湊"],
                ["1.25em", "適中"],
                ["1.75em", "寬鬆"],
              ] as const
            ).map(([gap, label]) => (
              <button
                key={gap}
                type="button"
                onClick={() => onUpdateTypography({ paragraphGap: gap })}
                className="px-2 py-1.5 border cursor-pointer"
                style={{
                  borderRadius: "var(--radius-sm)",
                  borderColor:
                    typography.paragraphGap === gap
                      ? "var(--accent-primary)"
                      : "var(--border-subtle)",
                  backgroundColor:
                    typography.paragraphGap === gap ? "var(--accent-subtle)" : "var(--bg-surface)",
                  color:
                    typography.paragraphGap === gap
                      ? "var(--accent-primary)"
                      : "var(--text-primary)",
                }}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-col gap-2">
          <span className="block" style={{ color: "var(--text-secondary)" }}>
            對齊
          </span>
          <div className="grid grid-cols-2 gap-2">
            {(
              [
                ["left", "靠左"],
                ["justify", "左右對齊"],
              ] as const
            ).map(([align, label]) => (
              <button
                key={align}
                type="button"
                onClick={() => onUpdateTypography({ textAlign: align })}
                className="px-2 py-1.5 border cursor-pointer whitespace-nowrap"
                style={{
                  borderRadius: "var(--radius-sm)",
                  borderColor:
                    typography.textAlign === align
                      ? "var(--accent-primary)"
                      : "var(--border-subtle)",
                  backgroundColor:
                    typography.textAlign === align ? "var(--accent-subtle)" : "var(--bg-surface)",
                  color:
                    typography.textAlign === align
                      ? "var(--accent-primary)"
                      : "var(--text-primary)",
                }}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-col gap-2">
          <span className="block" style={{ color: "var(--text-secondary)" }}>
            字距
          </span>
          <div className="grid grid-cols-3 gap-2">
            {(
              [
                ["0em", "標準"],
                ["0.02em", "微寬"],
                ["0.05em", "寬鬆"],
              ] as const
            ).map(([ls, label]) => (
              <button
                key={ls}
                type="button"
                onClick={() => onUpdateTypography({ letterSpacing: ls })}
                className="px-2 py-1.5 border cursor-pointer whitespace-nowrap"
                style={{
                  borderRadius: "var(--radius-sm)",
                  borderColor:
                    typography.letterSpacing === ls
                      ? "var(--accent-primary)"
                      : "var(--border-subtle)",
                  backgroundColor:
                    typography.letterSpacing === ls ? "var(--accent-subtle)" : "var(--bg-surface)",
                  color:
                    typography.letterSpacing === ls
                      ? "var(--accent-primary)"
                      : "var(--text-primary)",
                }}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      </div>
    </>
  );
}
