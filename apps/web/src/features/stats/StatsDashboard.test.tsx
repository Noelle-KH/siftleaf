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
});
