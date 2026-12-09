import { ACCENT_MODES, THEME_MODES } from "@siftleaf/shared";
import { SiftleafLogo } from "./design-system/SiftleafLogo";
import { AppearanceProvider, useAppearance } from "./design-system/theme";

function ShellPreview() {
  const { theme, accent, setTheme, setAccent } = useAppearance();

  return (
    <main
      className="min-h-screen flex flex-col items-center justify-center p-6"
      style={{ backgroundColor: "var(--bg-canvas)", color: "var(--text-primary)" }}
    >
      <div
        className="w-full max-w-md p-6 border"
        style={{
          backgroundColor: "var(--bg-surface)",
          borderColor: "var(--border-subtle)",
          borderRadius: "var(--radius-md)",
        }}
      >
        <div className="flex items-center gap-2.5 mb-4">
          <span style={{ color: "var(--accent-primary)" }}>
            <SiftleafLogo size={28} />
          </span>
          <h1 className="text-lg font-semibold tracking-tight">Siftleaf</h1>
        </div>
        <p className="text-sm mb-6" style={{ color: "var(--text-secondary)" }}>
          Distraction-free EPUB / PDF reader with BYOK AI and Obsidian export.
        </p>

        <div className="space-y-4">
          <div>
            <p className="text-xs font-medium mb-2" style={{ color: "var(--text-muted)" }}>
              Theme
            </p>
            <div className="flex gap-2">
              {THEME_MODES.map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setTheme(mode)}
                  className="px-3 py-1.5 text-xs font-medium border cursor-pointer"
                  style={{
                    borderRadius: "var(--radius-sm)",
                    borderColor: theme === mode ? "var(--accent-primary)" : "var(--border-subtle)",
                    backgroundColor: theme === mode ? "var(--accent-subtle)" : "var(--bg-elevated)",
                    color: theme === mode ? "var(--accent-primary)" : "var(--text-primary)",
                  }}
                >
                  {mode}
                </button>
              ))}
            </div>
          </div>

          <div>
            <p className="text-xs font-medium mb-2" style={{ color: "var(--text-muted)" }}>
              Accent
            </p>
            <div className="flex gap-2">
              {ACCENT_MODES.map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setAccent(mode)}
                  className="px-3 py-1.5 text-xs font-medium border cursor-pointer"
                  style={{
                    borderRadius: "var(--radius-sm)",
                    borderColor: accent === mode ? "var(--accent-primary)" : "var(--border-subtle)",
                    backgroundColor:
                      accent === mode ? "var(--accent-primary)" : "var(--bg-elevated)",
                    color: accent === mode ? "var(--accent-contrast)" : "var(--text-primary)",
                  }}
                >
                  {mode}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </main>
  );
}

export function App() {
  return (
    <AppearanceProvider>
      <ShellPreview />
    </AppearanceProvider>
  );
}
