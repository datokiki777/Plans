import { useEffect, useRef } from "react";

/**
 * Android/browser "Back" for an app that also uses a router.
 *
 * 1. Panels (dialogs): each open panel owns one extra history entry marked with its depth.
 *    Back lands on an entry of lower depth, so every panel deeper than that closes -
 *    the app stays open. Route changes made while a panel is open sit above its entry and are
 *    never mistaken for "close the panel".
 * 2. "Press Back again to exit": one guard entry sits above the app's first history entry.
 *    Back onto the first entry shows a hint and re-arms the guard; a second Back within two
 *    seconds leaves the app.
 */

export const EXIT_WINDOW_MS = 2000;

interface HistoryLike {
  state: unknown;
  pushState(state: unknown, title: string): void;
  back(): void;
}

interface PanelState {
  btId?: number;
  btDepth?: number;
  rootGuard?: boolean;
  idx?: number;
}

interface Entry {
  id: number;
  depth: number;
  close: () => void;
}

/** True when the entry we landed on is the app's first one (below the guard). */
function isBottomEntry(state: unknown): boolean {
  const s = state as PanelState | null;
  if (!s) return true;
  if (s.rootGuard || s.btDepth) return false;
  return s.idx === undefined || s.idx === 0;
}

export function createBackNav(history: HistoryLike) {
  const stack: Entry[] = [];
  let nextId = 1;
  let ownPops = 0;
  let rootBack: (() => void) | null = null;
  let guardPushed = false;

  function onPop(state: unknown) {
    if (ownPops > 0) {
      ownPops -= 1;
      return;
    }
    const landed = (state as PanelState | null)?.btDepth ?? 0;
    let closedAny = false;
    for (let top = stack[stack.length - 1]; top && top.depth > landed; top = stack[stack.length - 1]) {
      stack.pop();
      closedAny = true;
      top.close();
    }
    if (!closedAny && isBottomEntry(state)) rootBack?.();
  }

  function openPanel(close: () => void): () => void {
    const entry: Entry = { id: nextId++, depth: stack.length + 1, close };
    stack.push(entry);
    history.pushState({ btId: entry.id, btDepth: entry.depth }, "");
    return () => {
      const index = stack.indexOf(entry);
      if (index === -1) return; // already closed by the Back button itself
      stack.splice(index, 1);
      // Remove our history entry only if we are still standing on it: after a route change
      // the entry is buried, and going back would undo the person's navigation.
      if ((history.state as PanelState | null)?.btId === entry.id) {
        ownPops += 1;
        history.back();
      }
    };
  }

  function enableExitGuard(onHint: () => void): () => void {
    if (!guardPushed) {
      guardPushed = true;
      history.pushState({ rootGuard: true }, "");
    }
    let armed = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    rootBack = () => {
      if (armed) {
        armed = false;
        clearTimeout(timer);
        ownPops += 1;
        history.back(); // the guard is already gone: this leaves the app
        return;
      }
      armed = true;
      history.pushState({ rootGuard: true }, "");
      onHint();
      timer = setTimeout(() => {
        armed = false;
      }, EXIT_WINDOW_MS);
    };
    return () => {
      rootBack = null;
      clearTimeout(timer);
    };
  }

  return { onPop, openPanel, enableExitGuard };
}

const browserNav = typeof window !== "undefined" ? createBackNav(window.history) : null;
let listening = false;

function ensureListening() {
  if (listening || !browserNav) return;
  listening = true;
  window.addEventListener("popstate", (e) => browserNav.onPop(e.state));
}

/** While `open`, Android Back closes this panel instead of leaving the page. */
export function useBackToClose(open: boolean, close: () => void) {
  const closeRef = useRef(close);
  closeRef.current = close;
  useEffect(() => {
    if (!open || !browserNav) return;
    ensureListening();
    return browserNav.openPanel(() => closeRef.current());
  }, [open]);
}

/** The installed app only; in a plain browser tab Back is left alone. */
export function isStandalone(): boolean {
  try {
    return window.matchMedia?.("(display-mode: standalone)").matches === true;
  } catch {
    return false;
  }
}

export function useDoubleBackToExit(enabled: boolean, onHint: () => void) {
  const hintRef = useRef(onHint);
  hintRef.current = onHint;
  useEffect(() => {
    if (!enabled || !browserNav) return;
    ensureListening();
    return browserNav.enableExitGuard(() => hintRef.current());
  }, [enabled]);
}
