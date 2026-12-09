import { SiftleafLogo } from "../../design-system/SiftleafLogo";

export interface LoginViewProps {
  apiBaseUrl?: string;
}

export function LoginView({ apiBaseUrl = "" }: LoginViewProps) {
  const loginHref = `${apiBaseUrl.replace(/\/$/, "")}/api/auth/google`;

  return (
    <main
      className="min-h-screen flex items-center justify-center p-6"
      style={{ backgroundColor: "var(--bg-canvas)", color: "var(--text-primary)" }}
    >
      <section
        className="w-full max-w-sm p-8 border flex flex-col items-center text-center"
        style={{
          backgroundColor: "var(--bg-surface)",
          borderColor: "var(--border-subtle)",
          borderRadius: "var(--radius-lg)",
        }}
      >
        <div className="flex items-center gap-3 mb-3">
          <span style={{ color: "var(--accent-primary)" }}>
            <SiftleafLogo size={28} />
          </span>
          <h1 className="text-2xl font-semibold tracking-tight">Siftleaf</h1>
        </div>
        <p className="text-sm mb-8" style={{ color: "var(--text-secondary)" }}>
          極致專注的 EPUB / PDF 閱讀器，串連 BYOK AI 輔助與 Obsidian 知識庫。
        </p>

        <a
          href={loginHref}
          className="w-full py-2.5 px-4 text-sm font-medium border text-center transition-colors"
          style={{
            backgroundColor: "var(--accent-primary)",
            color: "var(--accent-contrast)",
            borderColor: "var(--accent-primary)",
            borderRadius: "var(--radius-sm)",
          }}
        >
          使用 Google 帳號登入
        </a>
      </section>
    </main>
  );
}
