import { useCallback, useEffect, useState } from "react";

export type AppTab = "library" | "reader" | "notes" | "stats" | "settings";

export interface AppRoute {
  tab: AppTab;
  bookId: string | null;
}

export function parseAppRoute(pathname: string): AppRoute {
  const clean = pathname.replace(/\/+$/, "") || "/";
  if (clean === "/" || clean === "/library") {
    return { tab: "library", bookId: null };
  }
  if (clean === "/notes") {
    return { tab: "notes", bookId: null };
  }
  if (clean === "/stats") {
    return { tab: "stats", bookId: null };
  }
  if (clean === "/settings") {
    return { tab: "settings", bookId: null };
  }
  if (clean === "/read") {
    return { tab: "reader", bookId: null };
  }
  if (clean.startsWith("/read/")) {
    const rawId = clean.slice("/read/".length);
    try {
      const decoded = decodeURIComponent(rawId);
      return { tab: "reader", bookId: decoded || null };
    } catch {
      return { tab: "reader", bookId: rawId || null };
    }
  }
  return { tab: "library", bookId: null };
}

export function buildAppPath(route: AppRoute): string {
  if (route.tab === "reader") {
    return route.bookId ? `/read/${encodeURIComponent(route.bookId)}` : "/read";
  }
  if (route.tab === "notes") return "/notes";
  if (route.tab === "stats") return "/stats";
  if (route.tab === "settings") return "/settings";
  return "/library";
}

export function useAppRoute() {
  const [route, setRoute] = useState<AppRoute>(() =>
    typeof window !== "undefined"
      ? parseAppRoute(window.location.pathname)
      : { tab: "library", bookId: null },
  );

  useEffect(() => {
    const onPopState = () => {
      setRoute(parseAppRoute(window.location.pathname));
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  const navigate = useCallback((next: AppRoute, options?: { replace?: boolean }) => {
    setRoute(next);
    if (typeof window === "undefined") return;
    const targetPath = buildAppPath(next);
    if (window.location.pathname !== targetPath) {
      if (options?.replace) {
        window.history.replaceState(null, "", targetPath);
      } else {
        window.history.pushState(null, "", targetPath);
      }
    }
  }, []);

  return { route, navigate };
}
