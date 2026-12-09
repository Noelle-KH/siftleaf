import { useEffect } from "react";

export interface ReaderShortcutHandlers {
  onToggleLeftSidebar: () => void;
  onToggleRightSidebar: () => void;
  onToggleFocusMode: () => void;
  onToggleCropMode?: () => void;
  onToggleCheatsheet: () => void;
  onPrevPage?: () => void;
  onNextPage?: () => void;
}

function isEditableElement(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName.toLowerCase();
  if (tag === "input" || tag === "textarea" || tag === "select") {
    return true;
  }
  return target.isContentEditable;
}

export function useReaderShortcuts(handlers: ReaderShortcutHandlers): void {
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      if (isEditableElement(event.target) || isEditableElement(document.activeElement)) {
        return;
      }

      const key = event.key;
      if (key === "[") {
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
