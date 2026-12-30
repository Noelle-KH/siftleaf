import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ByokSettingsCard } from "./ByokSettingsCard";

describe("ByokSettingsCard", () => {
  it("switches AI providers, shows Base URL only for openai_compatible, saves config, and tests connection", async () => {
    const onSave = vi.fn().mockResolvedValue(undefined);
    const onTestConnection = vi.fn().mockResolvedValue({ ok: true, message: "連線測試成功" });

    render(
      <ByokSettingsCard
        initialProvider="openai"
        initialModel="gpt-4o-mini"
        maskedApiKey="sk-proj-...8a2f"
        onSave={onSave}
        onTestConnection={onTestConnection}
      />,
    );

    expect(screen.getByText("目前已設定金鑰：sk-proj-...8a2f")).toBeInTheDocument();
    expect(screen.queryByLabelText("自訂 Base URL")).not.toBeInTheDocument();

    // Switch to openai_compatible -> Base URL input appears
    fireEvent.change(screen.getByLabelText("AI Provider"), {
      target: { value: "openai_compatible" },
    });
    const baseUrlInput = screen.getByLabelText("自訂 Base URL");
    expect(baseUrlInput).toBeInTheDocument();
    fireEvent.change(baseUrlInput, { target: { value: "https://api.deepseek.com/v1" } });

    fireEvent.change(screen.getByLabelText("AI Model"), { target: { value: "deepseek-chat" } });
    const keyInput = screen.getByLabelText("BYOK API Key");
    expect(keyInput).toHaveAttribute("autocomplete", "new-password");
    fireEvent.change(keyInput, { target: { value: "sk-custom-key" } });
    fireEvent.click(screen.getByRole("button", { name: "儲存金鑰" }));

    expect(onSave).toHaveBeenCalledWith({
      provider: "openai_compatible",
      baseUrl: "https://api.deepseek.com/v1",
      model: "deepseek-chat",
      apiKey: "sk-custom-key",
    });

    // Test connection button
    fireEvent.click(screen.getByRole("button", { name: "測試連線" }));
    await waitFor(() => {
      expect(screen.getByText("連線測試成功")).toBeInTheDocument();
    });
    expect(onTestConnection).toHaveBeenCalledTimes(1);
  });
});
