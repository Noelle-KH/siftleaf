import { useEffect, useState, type FormEvent } from "react";
import type { AiProviderType } from "@siftleaf/shared";

const PROVIDER_OPTIONS: Array<{ value: AiProviderType; label: string; defaultModel: string }> = [
  { value: "openai", label: "OpenAI", defaultModel: "gpt-4o-mini" },
  { value: "gemini", label: "Google Gemini", defaultModel: "gemini-2.5-flash" },
  { value: "claude", label: "Anthropic Claude", defaultModel: "claude-3-5-sonnet-latest" },
  {
    value: "openai_compatible",
    label: "OpenAI 相容自訂端點",
    defaultModel: "deepseek-chat",
  },
];

export interface ByokSettingsSavePayload {
  provider: AiProviderType;
  baseUrl?: string;
  model: string;
  apiKey: string;
}

export interface ByokSettingsCardProps {
  initialProvider: AiProviderType;
  initialModel: string;
  initialBaseUrl?: string | null;
  maskedApiKey: string | null;
  onSave: (payload: ByokSettingsSavePayload) => Promise<void> | void;
  onTestConnection: () => Promise<{ ok: boolean; message: string }>;
}

export function ByokSettingsCard({
  initialProvider,
  initialModel,
  initialBaseUrl = null,
  maskedApiKey,
  onSave,
  onTestConnection,
}: ByokSettingsCardProps) {
  const [provider, setProvider] = useState<AiProviderType>(initialProvider);
  const [model, setModel] = useState(initialModel);
  const [baseUrl, setBaseUrl] = useState(initialBaseUrl ?? "");
  const [apiKey, setApiKey] = useState("");
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<{ ok: boolean; message: string } | null>(null);

  useEffect(() => {
    setProvider(initialProvider);
  }, [initialProvider]);

  useEffect(() => {
    setModel(initialModel);
  }, [initialModel]);

  useEffect(() => {
    setBaseUrl(initialBaseUrl ?? "");
  }, [initialBaseUrl]);

  const handleProviderChange = (next: AiProviderType) => {
    setProvider(next);
    const preset = PROVIDER_OPTIONS.find((p) => p.value === next);
    if (preset) {
      setModel(preset.defaultModel);
    }
    setTestResult(null);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!apiKey.trim() || !model.trim()) return;
    setSaving(true);
    setTestResult(null);
    try {
      const payload: ByokSettingsSavePayload = {
        provider,
        model: model.trim(),
        apiKey: apiKey.trim(),
      };
      if (provider === "openai_compatible" && baseUrl.trim()) {
        payload.baseUrl = baseUrl.trim();
      }
      await onSave(payload);
      setApiKey("");
    } finally {
      setSaving(false);
    }
  };

  const handleTest = async () => {
    setTesting(true);
    setTestResult(null);
    try {
      const result = await onTestConnection();
      setTestResult(result);
    } finally {
      setTesting(false);
    }
  };

  return (
    <form
      onSubmit={(e) => void handleSubmit(e)}
      className="p-6 border space-y-4"
      style={{
        backgroundColor: "var(--bg-surface)",
        borderColor: "var(--border-subtle)",
        borderRadius: "var(--radius-md)",
      }}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-base font-semibold">BYOK AI 設定（AES-256-GCM 加密）</h2>
        {maskedApiKey && (
          <span className="text-xs font-medium" style={{ color: "var(--status-success)" }}>
            目前已設定金鑰：{maskedApiKey}
          </span>
        )}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <label className="block text-xs space-y-1" style={{ color: "var(--text-secondary)" }}>
          <span>AI 供應商</span>
          <select
            aria-label="AI Provider"
            value={provider}
            onChange={(e) => handleProviderChange(e.target.value as AiProviderType)}
            className="w-full px-2.5 py-1.5 text-xs border cursor-pointer"
            style={{
              backgroundColor: "var(--bg-subtle)",
              borderColor: "var(--border-subtle)",
              color: "var(--text-primary)",
              borderRadius: "var(--radius-sm)",
            }}
          >
            {PROVIDER_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </label>

        <label className="block text-xs space-y-1" style={{ color: "var(--text-secondary)" }}>
          <span>模型名稱</span>
          <input
            type="text"
            aria-label="AI Model"
            value={model}
            onChange={(e) => setModel(e.target.value)}
            placeholder="例如：gpt-4o-mini"
            className="w-full px-2.5 py-1.5 text-xs border"
            style={{
              backgroundColor: "var(--bg-subtle)",
              borderColor: "var(--border-subtle)",
              color: "var(--text-primary)",
              borderRadius: "var(--radius-sm)",
            }}
          />
        </label>
      </div>

      {provider === "openai_compatible" && (
        <label className="block text-xs space-y-1" style={{ color: "var(--text-secondary)" }}>
          <span>自訂 Base URL</span>
          <input
            type="url"
            aria-label="自訂 Base URL"
            value={baseUrl}
            onChange={(e) => setBaseUrl(e.target.value)}
            placeholder="https://api.example.com/v1"
            className="w-full px-2.5 py-1.5 text-xs border"
            style={{
              backgroundColor: "var(--bg-subtle)",
              borderColor: "var(--border-subtle)",
              color: "var(--text-primary)",
              borderRadius: "var(--radius-sm)",
            }}
          />
        </label>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <input
          type="password"
          autoComplete="new-password"
          aria-label="BYOK API Key"
          placeholder="貼上你的 API Key（加密儲存，絕不回傳明文）"
          value={apiKey}
          onChange={(e) => setApiKey(e.target.value)}
          className="flex-1 min-w-[200px] px-2.5 py-1.5 text-xs border"
          style={{
            backgroundColor: "var(--bg-subtle)",
            borderColor: "var(--border-subtle)",
            color: "var(--text-primary)",
            borderRadius: "var(--radius-sm)",
          }}
        />
        <button
          type="submit"
          disabled={saving}
          className="px-3.5 py-1.5 text-xs font-medium cursor-pointer disabled:opacity-50"
          style={{
            backgroundColor: "var(--accent-primary)",
            color: "var(--accent-contrast)",
            borderRadius: "var(--radius-sm)",
          }}
        >
          {saving ? "儲存中..." : "儲存金鑰"}
        </button>
        <button
          type="button"
          disabled={testing || !maskedApiKey}
          onClick={() => void handleTest()}
          className="px-3 py-1.5 text-xs font-medium border cursor-pointer disabled:opacity-40"
          style={{
            borderColor: "var(--border-strong)",
            backgroundColor: "var(--bg-elevated)",
            color: "var(--text-primary)",
            borderRadius: "var(--radius-sm)",
          }}
        >
          {testing ? "測試中..." : "測試連線"}
        </button>
      </div>

      {testResult && (
        <p
          role="status"
          className="text-xs font-medium"
          style={{
            color: testResult.ok ? "var(--status-success)" : "var(--status-danger)",
          }}
        >
          {testResult.message}
        </p>
      )}
    </form>
  );
}
