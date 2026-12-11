import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { StatsDashboard } from "./StatsDashboard";

describe("StatsDashboard", () => {
  it("displays formatted today/week/month/total reading duration and completion counts", () => {
    render(
      <StatsDashboard
        stats={{
          todaySeconds: 1800,
          weekSeconds: 7200,
          monthSeconds: 36000,
          totalSeconds: 72000,
          completedBooksCount: 3,
          totalBooksCount: 10,
        }}
      />,
    );

    expect(screen.getByText("30m")).toBeInTheDocument();
    expect(screen.getByText("2h 0m")).toBeInTheDocument();
    expect(screen.getByText("10h 0m")).toBeInTheDocument();
    expect(screen.getByText("20h 0m")).toBeInTheDocument();
    expect(screen.getByText("3 / 10")).toBeInTheDocument();
  });

  it("displays BYOK AI token usage summary when aiUsage is provided", () => {
    render(
      <StatsDashboard
        stats={{
          todaySeconds: 0,
          weekSeconds: 0,
          monthSeconds: 0,
          totalSeconds: 0,
          completedBooksCount: 0,
          totalBooksCount: 0,
        }}
        aiUsage={{
          todayPromptTokens: 1200,
          todayCompletionTokens: 300,
          monthPromptTokens: 15000,
          monthCompletionTokens: 5000,
          totalPromptTokens: 40000,
          totalCompletionTokens: 12000,
          totalRequests: 18,
        }}
      />,
    );

    expect(screen.getByText("BYOK AI 用量統計")).toBeInTheDocument();
    expect(screen.getByText("1,500")).toBeInTheDocument();
    expect(screen.getByText("20,000")).toBeInTheDocument();
    expect(screen.getByText("52,000")).toBeInTheDocument();
    expect(screen.getByText("18 次")).toBeInTheDocument();
  });
});
