import { act, render, screen, fireEvent } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { applyAppearance, AppearanceProvider, useAppearance } from "./theme";
import { SiftleafLogo } from "./SiftleafLogo";

function AppearanceProbe() {
  const {
    theme,
    resolvedTheme,
    accent,
    fontSize,
    lineHeight,
    setTheme,
    setAccent,
    setFontSize,
    setLineHeight,
    resetToSystemTheme,
  } = useAppearance();
  return (
    <div>
      <span data-testid="current-theme">{theme}</span>
      <span data-testid="resolved-theme">{resolvedTheme}</span>
      <span data-testid="current-accent">{accent}</span>
      <span data-testid="current-font-size">{fontSize}</span>
      <span data-testid="current-line-height">{lineHeight}</span>
      <button type="button" onClick={() => setTheme("system")}>
        Set System
      </button>
      <button type="button" onClick={() => setTheme("light")}>
        Set Light
      </button>
      <button type="button" onClick={() => setTheme("sepia")}>
        Set Sepia
      </button>
      <button type="button" onClick={() => setTheme("dark")}>
        Set Dark
      </button>
      <button type="button" onClick={() => setAccent("blue")}>
        Set Blue
      </button>
      <button type="button" onClick={() => resetToSystemTheme()}>
        Reset System
      </button>
      <button type="button" onClick={() => setFontSize(26)}>
        Set Font 26
      </button>
      <button type="button" onClick={() => setLineHeight(1.5)}>
        Set LineHeight 1.5
      </button>
    </div>
  );
}

describe("Design System appearance & brand", () => {
  const originalMatchMedia = window.matchMedia;

  beforeEach(() => {
    document.documentElement.removeAttribute("data-theme");
    document.documentElement.removeAttribute("data-accent");
    document.documentElement.style.removeProperty("--reader-font-size");
    document.documentElement.style.removeProperty("--reader-line-height");
  });

  afterEach(() => {
    window.matchMedia = originalMatchMedia;
  });

  it("applies default system theme (resolved to light) and sage accent to documentElement", () => {
    render(
      <AppearanceProvider>
        <AppearanceProbe />
      </AppearanceProvider>,
    );

    expect(screen.getByTestId("current-theme")).toHaveTextContent("system");
    expect(screen.getByTestId("resolved-theme")).toHaveTextContent("light");
    expect(screen.getByTestId("current-accent")).toHaveTextContent("sage");
    expect(document.documentElement.getAttribute("data-theme")).toBe("light");
    expect(document.documentElement.getAttribute("data-accent")).toBe("sage");
  });

  it("follows system prefers-color-scheme dark when theme is system", () => {
    window.matchMedia = vi.fn().mockImplementation((query: string) => ({
      matches: query.includes("dark"),
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    }));

    render(
      <AppearanceProvider>
        <AppearanceProbe />
      </AppearanceProvider>,
    );

    expect(screen.getByTestId("current-theme")).toHaveTextContent("system");
    expect(screen.getByTestId("resolved-theme")).toHaveTextContent("dark");
    expect(document.documentElement.getAttribute("data-theme")).toBe("dark");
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

    fireEvent.click(screen.getByText("Set Blue"));
    expect(document.documentElement.getAttribute("data-accent")).toBe("blue");
  });

  it("syncs reader fontSize (14..28) and lineHeight (1.4..2.2) to CSS custom properties", () => {
    render(
      <AppearanceProvider>
        <AppearanceProbe />
      </AppearanceProvider>,
    );

    expect(screen.getByTestId("current-font-size")).toHaveTextContent("18");
    expect(screen.getByTestId("current-line-height")).toHaveTextContent("1.8");
    expect(document.documentElement.style.getPropertyValue("--reader-font-size")).toBe("18px");
    expect(document.documentElement.style.getPropertyValue("--reader-line-height")).toBe("1.8");

    fireEvent.click(screen.getByText("Set Font 26"));
    expect(document.documentElement.style.getPropertyValue("--reader-font-size")).toBe("26px");

    fireEvent.click(screen.getByText("Set LineHeight 1.5"));
    expect(document.documentElement.style.getPropertyValue("--reader-line-height")).toBe("1.5");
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

  it("resets theme to system preference and accent to default sage on resetToSystemTheme, re-enabling live media updates", () => {
    let darkMatches = true;
    let changeHandler: ((e: MediaQueryListEvent) => void) | null = null;
    window.matchMedia = vi.fn().mockImplementation((query: string) => ({
      matches: query.includes("dark") ? darkMatches : false,
      media: query,
      addEventListener: (_event: string, cb: (e: MediaQueryListEvent) => void) => {
        changeHandler = cb;
      },
      removeEventListener: vi.fn(),
    }));

    render(
      <AppearanceProvider>
        <AppearanceProbe />
      </AppearanceProvider>,
    );

    expect(document.documentElement.getAttribute("data-theme")).toBe("dark");

    // Simulate user preference loaded from DB overriding system theme & accent
    fireEvent.click(screen.getByText("Set Light"));
    fireEvent.click(screen.getByText("Set Blue"));
    expect(document.documentElement.getAttribute("data-theme")).toBe("light");
    expect(document.documentElement.getAttribute("data-accent")).toBe("blue");

    // Simulate switching explicitly to system mode
    fireEvent.click(screen.getByText("Set System"));
    expect(screen.getByTestId("current-theme")).toHaveTextContent("system");
    expect(document.documentElement.getAttribute("data-theme")).toBe("dark");

    // Simulate logout reset
    fireEvent.click(screen.getByText("Set Sepia"));
    fireEvent.click(screen.getByText("Reset System"));
    expect(screen.getByTestId("current-theme")).toHaveTextContent("system");
    expect(document.documentElement.getAttribute("data-theme")).toBe("dark");
    expect(document.documentElement.getAttribute("data-accent")).toBe("sage");

    // Live system media change should work again after reset
    darkMatches = false;
    act(() => {
      if (changeHandler) {
        changeHandler({ matches: false } as MediaQueryListEvent);
      }
    });
    expect(document.documentElement.getAttribute("data-theme")).toBe("light");
  });
});
