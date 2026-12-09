import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { App } from "./App";

describe("App shell", () => {
  it("renders Siftleaf shell and allows toggling themes and accents", () => {
    render(<App />);

    expect(screen.getByRole("heading", { name: "Siftleaf" })).toBeInTheDocument();
    expect(document.documentElement.getAttribute("data-theme")).toBe("light");
    expect(document.documentElement.getAttribute("data-accent")).toBe("blue");

    fireEvent.click(screen.getByRole("button", { name: "sepia" }));
    expect(document.documentElement.getAttribute("data-theme")).toBe("sepia");

    fireEvent.click(screen.getByRole("button", { name: "amber" }));
    expect(document.documentElement.getAttribute("data-accent")).toBe("amber");
  });
});
