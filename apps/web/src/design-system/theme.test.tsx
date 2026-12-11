import { render, screen, fireEvent } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import { applyAppearance, AppearanceProvider, useAppearance } from "./theme";
import { SiftleafLogo } from "./SiftleafLogo";

function AppearanceProbe() {
  const { theme, accent, fontSize, lineHeight, setTheme, setAccent, setFontSize, setLineHeight } =
    useAppearance();
  return (
    <div>
      <span data-testid="current-theme">{theme}</span>
      <span data-testid="current-accent">{accent}</span>
      <span data-testid="current-font-size">{fontSize}</span>
      <span data-testid="current-line-height">{lineHeight}</span>
      <button type="button" onClick={() => setTheme("sepia")}>
        Set Sepia
      </button>
      <button type="button" onClick={() => setTheme("dark")}>
        Set Dark
      </button>
      <button type="button" onClick={() => setAccent("sage")}>
        Set Sage
      </button>
      <button type="button" onClick={() => setFontSize(20)}>
        Set Font 20
      </button>
      <button type="button" onClick={() => setLineHeight(2.0)}>
        Set LineHeight 2.0
      </button>
    </div>
  );
}

describe("Design System appearance & brand", () => {
  beforeEach(() => {
    document.documentElement.removeAttribute("data-theme");
    document.documentElement.removeAttribute("data-accent");
    document.documentElement.style.removeProperty("--reader-font-size");
    document.documentElement.style.removeProperty("--reader-line-height");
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

  it("syncs reader fontSize and lineHeight to CSS custom properties", () => {
    render(
      <AppearanceProvider>
        <AppearanceProbe />
      </AppearanceProvider>,
    );

    expect(screen.getByTestId("current-font-size")).toHaveTextContent("18");
    expect(screen.getByTestId("current-line-height")).toHaveTextContent("1.8");
    expect(document.documentElement.style.getPropertyValue("--reader-font-size")).toBe("18px");
    expect(document.documentElement.style.getPropertyValue("--reader-line-height")).toBe("1.8");

    fireEvent.click(screen.getByText("Set Font 20"));
    expect(document.documentElement.style.getPropertyValue("--reader-font-size")).toBe("20px");

    fireEvent.click(screen.getByText("Set LineHeight 2.0"));
    expect(document.documentElement.style.getPropertyValue("--reader-line-height")).toBe("2");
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
