import { useEffect } from "react";

export interface ReaderShortcutHandlers {
  onToggleLeftSidebar: () => void;
  onToggleRightSidebar: () => void;
  onToggleFocusMode: () => void;
  onToggleCropMode?: () => void;
  onToggleCheatsheet: () => void;
  onPrevPage?: () => void;
  onNextPage?: () => void;
  onScrollBy?: (deltaY: number, smooth?: boolean) => void;
  getPageScrollStep?: () => number;
}

function isEditableElement(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName.toLowerCase();
  if (tag === "input" || tag === "textarea" || tag === "select") {
    return true;
  }
  return target.isContentEditable;
}

function isInteractiveControl(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName.toLowerCase();
  return tag === "button" || tag === "a";
}

export function useReaderShortcuts(handlers: ReaderShortcutHandlers): void {
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      if (isEditableElement(event.target) || isEditableElement(document.activeElement)) {
        return;
      }

      const key = event.key;
      if (key === "ArrowDown" && handlers.onScrollBy) {
        event.preventDefault();
        handlers.onScrollBy(120, false);
      } else if (key === "ArrowUp" && handlers.onScrollBy) {
        event.preventDefault();
        handlers.onScrollBy(-120, false);
      } else if (key === "PageDown" && handlers.onScrollBy) {
        event.preventDefault();
        const step = handlers.getPageScrollStep?.() ?? 510;
        handlers.onScrollBy(step, true);
      } else if (key === "PageUp" && handlers.onScrollBy) {
        event.preventDefault();
        const step = handlers.getPageScrollStep?.() ?? 510;
        handlers.onScrollBy(-step, true);
      } else if (key === " " && handlers.onScrollBy && !isInteractiveControl(event.target)) {
        event.preventDefault();
        const step = handlers.getPageScrollStep?.() ?? 510;
        handlers.onScrollBy(event.shiftKey ? -step : step, true);
      } else if (key === "[") {
        event.preventDefault();
        handlers.onToggleLeftSidebar();
      } else if (key === "]") {
        event.preventDefault();
        handlers.onToggleRightSidebar();
      } else if (key === "f" || key === "F") {
        event.preventDefault();
        handlers.onToggleFocusMode();
      } else if ((key === "s" || key === "S") && handlers.onToggleCropMode) {
        event.preventDefault();
        handlers.onToggleCropMode();
      } else if (key === "?") {
        event.preventDefault();
        handlers.onToggleCheatsheet();
      } else if ((key === "ArrowLeft" || key === "k" || key === "K") && handlers.onPrevPage) {
        event.preventDefault();
        handlers.onPrevPage();
      } else if ((key === "ArrowRight" || key === "j" || key === "J") && handlers.onNextPage) {
        event.preventDefault();
        handlers.onNextPage();
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [handlers]);
}
