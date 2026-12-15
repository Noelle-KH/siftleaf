import { useState, type FormEvent } from "react";
import type { UpdatePreferencesInput } from "@siftleaf/shared";

export interface TaxonomySettingsPanelProps {
  presetAreas?: readonly string[];
  presetTags?: readonly string[];
  onUpdate: (patch: UpdatePreferencesInput) => Promise<void> | void;
}

export function TaxonomySettingsPanel({
  presetAreas = [],
  presetTags = [],
  onUpdate,
}: TaxonomySettingsPanelProps) {
  const safeAreas = Array.isArray(presetAreas) ? presetAreas : [];
  const safeTags = Array.isArray(presetTags) ? presetTags : [];
  const [areaInput, setAreaInput] = useState("");
  const [tagInput, setTagInput] = useState("");

  const handleAddArea = (e: FormEvent) => {
    e.preventDefault();
    const cleaned = areaInput.trim();
    if (!cleaned || safeAreas.includes(cleaned)) {
      setAreaInput("");
      return;
    }
    void onUpdate({ presetAreas: [...safeAreas, cleaned] });
    setAreaInput("");
  };

  const handleRemoveArea = (target: string) => {
    void onUpdate({ presetAreas: safeAreas.filter((a) => a !== target) });
  };

  const handleAddTag = (e: FormEvent) => {
    e.preventDefault();
    const cleaned = tagInput.trim().replace(/^#+/, "");
    if (!cleaned || safeTags.includes(cleaned)) {
      setTagInput("");
      return;
    }
    void onUpdate({ presetTags: [...safeTags, cleaned] });
    setTagInput("");
  };

  const handleRemoveTag = (target: string) => {
    void onUpdate({ presetTags: safeTags.filter((t) => t !== target) });
  };

  return (
    <div
      className="p-5 border space-y-5"
      style={{
        backgroundColor: "var(--bg-surface)",
        borderColor: "var(--border-subtle)",
        borderRadius: "var(--radius-md)",
      }}
    >
      <div>
        <h3 className="text-sm font-semibold" style={{ color: "var(--text-primary)" }}>
          常用領域 (Area) 與標籤 (Tag)
        </h3>
        <p className="text-xs mt-1" style={{ color: "var(--text-secondary)" }}>
          在此預先建立常用的 Area 與 Tag，上傳或編輯書籍時可一鍵點選套用。
        </p>
      </div>

      {/* Preset Areas */}
      <div className="space-y-2.5">
        <form onSubmit={handleAddArea} className="flex flex-wrap items-center gap-2">
          <input
            type="text"
            aria-label="新增領域 (Area)"
            value={areaInput}
            onChange={(e) => setAreaInput(e.target.value)}
            placeholder="新增常用 Area，例如：Finance & Trading"
            className="flex-1 min-w-[200px] px-2.5 py-1.5 text-sm border"
            style={{
              borderRadius: "var(--radius-sm)",
              backgroundColor: "var(--bg-subtle)",
              borderColor: "var(--border-subtle)",
              color: "var(--text-primary)",
            }}
          />
          <button
            type="submit"
            className="px-3 py-1.5 text-xs font-medium cursor-pointer"
            style={{
              borderRadius: "var(--radius-sm)",
              backgroundColor: "var(--accent-primary)",
              color: "var(--accent-contrast)",
            }}
          >
            新增領域
          </button>
        </form>

        {safeAreas.length === 0 ? (
          <p className="text-xs" style={{ color: "var(--text-muted)" }}>
            尚未建立常用領域。
          </p>
        ) : (
          <div className="flex flex-wrap gap-1.5">
            {safeAreas.map((area) => (
              <span
                key={area}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs border"
                style={{
                  borderRadius: "var(--radius-sm)",
                  backgroundColor: "var(--accent-subtle)",
                  borderColor: "var(--border-subtle)",
                  color: "var(--accent-primary)",
                }}
              >
                <span>{area}</span>
                <button
                  type="button"
                  aria-label={`移除領域 ${area}`}
                  onClick={() => handleRemoveArea(area)}
                  className="cursor-pointer opacity-75 hover:opacity-100"
                  style={{ color: "var(--accent-primary)" }}
                >
                  ×
                </button>
              </span>
            ))}
          </div>
        )}
      </div>

      {/* Preset Tags */}
      <div className="space-y-2.5 pt-4 border-t" style={{ borderColor: "var(--border-subtle)" }}>
        <form onSubmit={handleAddTag} className="flex flex-wrap items-center gap-2">
          <input
            type="text"
            aria-label="新增標籤 (Tag)"
            value={tagInput}
            onChange={(e) => setTagInput(e.target.value)}
            placeholder="新增常用 Tag，例如：quant、deep-work"
            className="flex-1 min-w-[200px] px-2.5 py-1.5 text-sm border"
            style={{
              borderRadius: "var(--radius-sm)",
              backgroundColor: "var(--bg-subtle)",
              borderColor: "var(--border-subtle)",
              color: "var(--text-primary)",
            }}
          />
          <button
            type="submit"
            className="px-3 py-1.5 text-xs font-medium cursor-pointer"
            style={{
              borderRadius: "var(--radius-sm)",
              backgroundColor: "var(--accent-primary)",
              color: "var(--accent-contrast)",
            }}
          >
            新增標籤
          </button>
        </form>

        {safeTags.length === 0 ? (
          <p className="text-xs" style={{ color: "var(--text-muted)" }}>
            尚未建立常用標籤。
          </p>
        ) : (
          <div className="flex flex-wrap gap-1.5">
            {safeTags.map((tag) => (
              <span
                key={tag}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs border"
                style={{
                  borderRadius: "9999px",
                  backgroundColor: "var(--bg-subtle)",
                  borderColor: "var(--border-subtle)",
                  color: "var(--text-secondary)",
                }}
              >
                <span>#{tag}</span>
                <button
                  type="button"
                  aria-label={`移除標籤 ${tag}`}
                  onClick={() => handleRemoveTag(tag)}
                  className="cursor-pointer opacity-75 hover:opacity-100"
                  style={{ color: "var(--text-secondary)" }}
                >
                  ×
                </button>
              </span>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
