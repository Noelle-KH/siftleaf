import { render, screen, fireEvent } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import { applyAppearance, AppearanceProvider, useAppearance } from "./theme";
import { SiftleafLogo } from "./SiftleafLogo";

function AppearanceProbe() {
  const { theme, accent, setTheme, setAccent } = useAppearance();
  return (
    <div>
      <span data-testid="current-theme">{theme}</span>
      <span data-testid="current-accent">{accent}</span>
      <button type="button" onClick={() => setTheme("sepia")}>
        Set Sepia
      </button>
      <button type="button" onClick={() => setTheme("dark")}>
        Set Dark
      </button>
      <button type="button" onClick={() => setAccent("sage")}>
        Set Sage
      </button>
    </div>
  );
}

describe("Design System appearance & brand", () => {
  beforeEach(() => {
    document.documentElement.removeAttribute("data-theme");
    document.documentElement.removeAttribute("data-accent");
  });

  it("applies default light theme and blue accent to documentElement", () => {
    render(
      <AppearanceProvider>
        <AppearanceProbe />
      </AppearanceProvider>,
    );

    expect(screen.getByTestId("current-theme")).toHaveTextContent("light");
    expect(screen.getByTestId("current-accent")).toHaveTextContent("blue");
    expect(document.documentElement.getAttribute("data-theme")).toBe("light");
    expect(document.documentElement.getAttribute("data-accent")).toBe("blue");
  });

  it("switches theme (Light/Dark/Sepia) and accent color modes", () => {
    render(
      <AppearanceProvider>
        <AppearanceProbe />
      </AppearanceProvider>,
    );

    fireEvent.click(screen.getByText("Set Sepia"));
    expect(document.documentElement.getAttribute("data-theme")).toBe("sepia");

    fireEvent.click(screen.getByText("Set Dark"));
    expect(document.documentElement.getAttribute("data-theme")).toBe("dark");

    fireEvent.click(screen.getByText("Set Sage"));
    expect(document.documentElement.getAttribute("data-accent")).toBe("sage");
  });

  it("supports direct DOM attribute application via applyAppearance", () => {
    applyAppearance("dark", "amber");
    expect(document.documentElement.getAttribute("data-theme")).toBe("dark");
    expect(document.documentElement.getAttribute("data-accent")).toBe("amber");
  });

  it("renders the Siftleaf Folded Leaf SVG brand logo using currentColor", () => {
    const { container } = render(<SiftleafLogo size={24} />);
    const svg = container.querySelector("svg");
    expect(svg).toBeInTheDocument();
    expect(svg).toHaveAttribute("viewBox", "0 0 44 44");
    expect(svg).toHaveAttribute("width", "24");
    expect(svg).toHaveAttribute("height", "24");
    expect(container.innerHTML).toContain("currentColor");
  });
});
