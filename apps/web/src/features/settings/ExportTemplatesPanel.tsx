import { useState } from "react";
import { DEFAULT_BOOK_NOTE_TEMPLATE } from "@siftleaf/shared";

export interface ExportTemplateItem {
  id: string;
  name: string;
  mode: "book_note" | "atomic_card";
  templateBody: string;
  groupBy: "chapter" | "color";
  imagePathPrefix: string;
  isDefault: boolean;
  createdAt?: string;
}

export interface CreateExportTemplateInput {
  name: string;
  mode: "book_note" | "atomic_card";
  templateBody: string;
  groupBy: "chapter" | "color";
  imagePathPrefix: string;
  isDefault: boolean;
}

export interface UpdateExportTemplateInput {
  name?: string;
  templateBody?: string;
  groupBy?: "chapter" | "color";
  imagePathPrefix?: string;
  isDefault?: boolean;
}

export interface ExportTemplatesPanelProps {
  templates: readonly ExportTemplateItem[];
  onCreate: (input: CreateExportTemplateInput) => Promise<void> | void;
  onUpdate: (id: string, patch: UpdateExportTemplateInput) => Promise<void> | void;
  onDelete: (id: string) => Promise<void> | void;
}

const DEFAULT_IMAGE_PREFIX = "assets/{{book_slug}}/";

export function ExportTemplatesPanel({
  templates,
  onCreate,
  onUpdate,
  onDelete,
}: ExportTemplatesPanelProps) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const [name, setName] = useState("");
  const [groupBy, setGroupBy] = useState<"chapter" | "color">("chapter");
  const [imagePathPrefix, setImagePathPrefix] = useState(DEFAULT_IMAGE_PREFIX);
  const [templateBody, setTemplateBody] = useState(DEFAULT_BOOK_NOTE_TEMPLATE);
  const [isDefault, setIsDefault] = useState(false);

  const resetForm = () => {
    setEditingId(null);
    setName("");
    setGroupBy("chapter");
    setImagePathPrefix(DEFAULT_IMAGE_PREFIX);
    setTemplateBody(DEFAULT_BOOK_NOTE_TEMPLATE);
    setIsDefault(false);
  };

  const startEditing = (tpl: ExportTemplateItem) => {
    setConfirmDeleteId(null);
    setEditingId(tpl.id);
    setName(tpl.name);
    setGroupBy(tpl.groupBy);
    setImagePathPrefix(tpl.imagePathPrefix);
    setTemplateBody(tpl.templateBody);
    setIsDefault(tpl.isDefault);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = name.trim();
    const trimmedBody = templateBody.trim();
    if (!trimmedName || !trimmedBody) return;

    const trimmedPrefix = imagePathPrefix.trim() || DEFAULT_IMAGE_PREFIX;

    if (editingId) {
      await onUpdate(editingId, {
        name: trimmedName,
        groupBy,
        imagePathPrefix: trimmedPrefix,
        templateBody: trimmedBody,
        isDefault,
      });
    } else {
      await onCreate({
        name: trimmedName,
        mode: "book_note",
        groupBy,
        imagePathPrefix: trimmedPrefix,
        templateBody: trimmedBody,
        isDefault,
      });
    }
    resetForm();
  };

  return (
    <div
      className="p-5 border space-y-4"
      style={{
        backgroundColor: "var(--bg-surface)",
        borderColor: "var(--border-subtle)",
        borderRadius: "var(--radius-md)",
      }}
    >
      <div>
        <h3 className="text-sm font-semibold" style={{ color: "var(--text-primary)" }}>
          Obsidian 自訂匯出範本
        </h3>
        <p className="text-xs mt-1" style={{ color: "var(--text-secondary)" }}>
          建立專屬 Markdown 匯出格式，支援變數：
          <code className="mx-1">{"{{title}}"}</code>
          <code className="mx-1">{"{{author}}"}</code>
          <code className="mx-1">{"{{area}}"}</code>
          <code className="mx-1">{"{{tags}}"}</code>
          <code className="mx-1">{"{{progress}}"}</code>
          <code className="mx-1">{"{{date}}"}</code>
          <code className="mx-1">{"{{summary}}"}</code>
          <code className="mx-1">{"{{annotations}}"}</code>
        </p>
      </div>

      {templates.length > 0 && (
        <ul className="space-y-2">
          {templates.map((tpl) => {
            const isConfirming = confirmDeleteId === tpl.id;
            return (
              <li
                key={tpl.id}
                className="flex flex-wrap items-center justify-between gap-2 p-3 border text-xs"
                style={{
                  backgroundColor: "var(--bg-subtle)",
                  borderColor:
                    editingId === tpl.id ? "var(--accent-primary)" : "var(--border-subtle)",
                  borderRadius: "var(--radius-sm)",
                }}
              >
                <div className="space-y-0.5">
                  <div className="flex items-center gap-2">
                    <span className="font-medium" style={{ color: "var(--text-primary)" }}>
                      {tpl.name}
                    </span>
                    {tpl.isDefault && (
                      <span
                        className="px-1.5 py-0.5 text-[10px] font-medium"
                        style={{
                          borderRadius: "var(--radius-sm)",
                          backgroundColor: "var(--accent-subtle)",
                          color: "var(--accent-primary)",
                        }}
                      >
                        預設
                      </span>
                    )}
                  </div>
                  <div style={{ color: "var(--text-muted)" }}>
                    分組：{tpl.groupBy === "chapter" ? "依章節" : "依螢光筆語意"} · 圖片前綴：
                    {tpl.imagePathPrefix}
                  </div>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => startEditing(tpl)}
                    className="px-2.5 py-1 border cursor-pointer"
                    style={{
                      borderRadius: "var(--radius-sm)",
                      borderColor: "var(--border-subtle)",
                      backgroundColor: "var(--bg-surface)",
                      color: "var(--text-secondary)",
                    }}
                  >
                    編輯
                  </button>
                  {isConfirming ? (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          setConfirmDeleteId(null);
                          void onDelete(tpl.id);
                        }}
                        className="px-2.5 py-1 font-medium cursor-pointer"
                        style={{
                          borderRadius: "var(--radius-sm)",
                          backgroundColor: "var(--status-danger)",
                          color: "var(--accent-contrast)",
                        }}
                      >
                        確認刪除
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        className="px-2 py-1 border cursor-pointer"
                        style={{
                          borderRadius: "var(--radius-sm)",
                          borderColor: "var(--border-subtle)",
                          color: "var(--text-secondary)",
                        }}
                      >
                        取消
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(tpl.id)}
                      className="px-2.5 py-1 border cursor-pointer"
                      style={{
                        borderRadius: "var(--radius-sm)",
                        borderColor: "var(--border-subtle)",
                        color: "var(--status-danger)",
                      }}
                    >
                      刪除
                    </button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}

      <form
        onSubmit={(e) => void handleSubmit(e)}
        className="space-y-3 pt-2 border-t"
        style={{ borderColor: "var(--border-subtle)" }}
      >
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <label className="space-y-1 text-xs" style={{ color: "var(--text-secondary)" }}>
            <span>範本名稱</span>
            <input
              aria-label="範本名稱"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="例：Zettelkasten 讀書筆記"
              className="w-full px-2.5 py-1.5 text-sm border"
              style={{
                borderRadius: "var(--radius-sm)",
                backgroundColor: "var(--bg-subtle)",
                borderColor: "var(--border-subtle)",
                color: "var(--text-primary)",
              }}
            />
          </label>

          <label className="space-y-1 text-xs" style={{ color: "var(--text-secondary)" }}>
            <span>預設分組</span>
            <select
              aria-label="預設分組"
              value={groupBy}
              onChange={(e) => setGroupBy(e.target.value as "chapter" | "color")}
              className="w-full px-2.5 py-1.5 text-sm border cursor-pointer"
              style={{
                borderRadius: "var(--radius-sm)",
                backgroundColor: "var(--bg-subtle)",
                borderColor: "var(--border-subtle)",
                color: "var(--text-primary)",
              }}
            >
              <option value="chapter">依章節順序</option>
              <option value="color">依螢光筆語意</option>
            </select>
          </label>

          <label className="space-y-1 text-xs" style={{ color: "var(--text-secondary)" }}>
            <span>圖片路徑前綴</span>
            <input
              aria-label="圖片路徑前綴"
              value={imagePathPrefix}
              onChange={(e) => setImagePathPrefix(e.target.value)}
              placeholder="assets/{{book_slug}}/"
              className="w-full px-2.5 py-1.5 text-sm border"
              style={{
                borderRadius: "var(--radius-sm)",
                backgroundColor: "var(--bg-subtle)",
                borderColor: "var(--border-subtle)",
                color: "var(--text-primary)",
              }}
            />
          </label>
        </div>

        <label className="block space-y-1 text-xs" style={{ color: "var(--text-secondary)" }}>
          <span>範本內容（Markdown）</span>
          <textarea
            aria-label="範本內容"
            rows={7}
            value={templateBody}
            onChange={(e) => setTemplateBody(e.target.value)}
            className="w-full px-3 py-2 text-xs border"
            style={{
              borderRadius: "var(--radius-sm)",
              backgroundColor: "var(--bg-subtle)",
              borderColor: "var(--border-subtle)",
              color: "var(--text-primary)",
              fontFamily: "var(--font-mono)",
            }}
          />
        </label>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <label
            className="inline-flex items-center gap-2 text-xs cursor-pointer"
            style={{ color: "var(--text-secondary)" }}
          >
            <input
              type="checkbox"
              aria-label="設為預設範本"
              checked={isDefault}
              onChange={(e) => setIsDefault(e.target.checked)}
            />
            <span>設為匯出預設範本</span>
          </label>

          <div className="flex items-center gap-2">
            {editingId && (
              <button
                type="button"
                onClick={resetForm}
                className="px-3 py-1.5 text-xs border cursor-pointer"
                style={{
                  borderRadius: "var(--radius-sm)",
                  borderColor: "var(--border-subtle)",
                  color: "var(--text-secondary)",
                }}
              >
                取消編輯
              </button>
            )}
            <button
              type="submit"
              className="px-3.5 py-1.5 text-xs font-medium cursor-pointer"
              style={{
                borderRadius: "var(--radius-sm)",
                backgroundColor: "var(--accent-primary)",
                color: "var(--accent-contrast)",
              }}
            >
              {editingId ? "儲存變更" : "新增範本"}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
