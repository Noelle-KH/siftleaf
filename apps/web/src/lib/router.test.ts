import { act, renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import { buildAppPath, parseAppRoute, useAppRoute } from "./router";

describe("App URL router", () => {
  beforeEach(() => {
    window.history.replaceState(null, "", "/");
  });

  it("parses and builds routes cleanly for library, reader, stats, settings, and fallback", () => {
    expect(parseAppRoute("/")).toEqual({ tab: "library", bookId: null });
    expect(parseAppRoute("/library")).toEqual({ tab: "library", bookId: null });
    expect(parseAppRoute("/read/book-42")).toEqual({ tab: "reader", bookId: "book-42" });
    expect(parseAppRoute("/read/book%2042")).toEqual({ tab: "reader", bookId: "book 42" });
    expect(parseAppRoute("/read")).toEqual({ tab: "reader", bookId: null });
    expect(parseAppRoute("/notes")).toEqual({ tab: "notes", bookId: null });
    expect(parseAppRoute("/stats")).toEqual({ tab: "stats", bookId: null });
    expect(parseAppRoute("/settings")).toEqual({ tab: "settings", bookId: null });
    expect(parseAppRoute("/unknown-path")).toEqual({ tab: "library", bookId: null });

    expect(buildAppPath({ tab: "library", bookId: null })).toBe("/library");
    expect(buildAppPath({ tab: "reader", bookId: "book-42" })).toBe("/read/book-42");
    expect(buildAppPath({ tab: "reader", bookId: null })).toBe("/read");
    expect(buildAppPath({ tab: "notes", bookId: null })).toBe("/notes");
    expect(buildAppPath({ tab: "stats", bookId: null })).toBe("/stats");
    expect(buildAppPath({ tab: "settings", bookId: null })).toBe("/settings");
  });

  it("navigates via pushState and responds to browser popstate events", () => {
    window.history.replaceState(null, "", "/read/initial-book");
    const { result } = renderHook(() => useAppRoute());

    expect(result.current.route).toEqual({ tab: "reader", bookId: "initial-book" });

    act(() => {
      result.current.navigate({ tab: "settings", bookId: null });
    });
    expect(window.location.pathname).toBe("/settings");
    expect(result.current.route).toEqual({ tab: "settings", bookId: null });

    act(() => {
      window.history.replaceState(null, "", "/read/book-99");
      window.dispatchEvent(new PopStateEvent("popstate"));
    });
    expect(result.current.route).toEqual({ tab: "reader", bookId: "book-99" });
  });
});
