import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createBackNav } from "./backNav";

/** A tiny fake of window.history: an array of entries plus a position. */
function fakeHistory() {
  const entries: unknown[] = [{ idx: 0 }];
  let pos = 0;
  const h = {
    get state() {
      return entries[pos];
    },
    pushState: vi.fn((state: unknown, _title?: string) => {
      entries.splice(pos + 1);
      entries.push(state);
      pos += 1;
    }),
    back: vi.fn(() => {
      pos -= 1;
    }),
  };
  /** The user (or the router) goes Back once; returns the state landed on. */
  const userBack = () => {
    pos -= 1;
    return entries[pos];
  };
  return { h, userBack, entries, get pos() { return pos; } };
}

describe("panels", () => {
  it("Back closes the open panel and removes nothing else", () => {
    const f = fakeHistory();
    const nav = createBackNav(f.h);
    const close = vi.fn();
    nav.openPanel(close);
    nav.onPop(f.userBack());
    expect(close).toHaveBeenCalledTimes(1);
  });

  it("closing from the UI removes the panel's entry again", () => {
    const f = fakeHistory();
    const nav = createBackNav(f.h);
    const dispose = nav.openPanel(() => {});
    dispose();
    expect(f.h.back).toHaveBeenCalledTimes(1);
    expect(f.pos).toBe(0);
  });

  it("nested panels unwind one at a time", () => {
    const f = fakeHistory();
    const nav = createBackNav(f.h);
    const a = vi.fn();
    const b = vi.fn();
    nav.openPanel(a);
    nav.openPanel(b);
    nav.onPop(f.userBack());
    expect(b).toHaveBeenCalledTimes(1);
    expect(a).not.toHaveBeenCalled();
    nav.onPop(f.userBack());
    expect(a).toHaveBeenCalledTimes(1);
  });

  it("a route change while a panel is open is never undone when the panel unmounts", () => {
    const f = fakeHistory();
    const nav = createBackNav(f.h);
    const dispose = nav.openPanel(() => {});
    f.h.pushState({ idx: 1 }, ""); // the router navigates (bottom nav tapped)
    f.h.back.mockClear();
    dispose(); // the old page, and its dialog, unmount
    expect(f.h.back).not.toHaveBeenCalled();
    expect(f.pos).toBe(2);
  });

  it("Back from a route opened above a panel does not close that panel", () => {
    const f = fakeHistory();
    const nav = createBackNav(f.h);
    const close = vi.fn();
    nav.openPanel(close);
    f.h.pushState({ idx: 1 }, "");
    nav.onPop(f.userBack()); // lands on the panel entry
    expect(close).not.toHaveBeenCalled();
  });
});

describe("press Back again to exit", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("first Back onto the first entry shows the hint; a second within 2s leaves", () => {
    const f = fakeHistory();
    const nav = createBackNav(f.h);
    const hint = vi.fn();
    nav.enableExitGuard(hint);
    nav.onPop(f.userBack()); // from the guard to the first entry
    expect(hint).toHaveBeenCalledTimes(1);
    f.h.back.mockClear();
    nav.onPop(f.userBack()); // guard was re-pushed; Back onto the first entry again
    expect(f.h.back).toHaveBeenCalledTimes(1);
    expect(hint).toHaveBeenCalledTimes(1);
  });

  it("a Back after the 2s window is a first Back again", () => {
    const f = fakeHistory();
    const nav = createBackNav(f.h);
    const hint = vi.fn();
    nav.enableExitGuard(hint);
    nav.onPop(f.userBack());
    vi.advanceTimersByTime(2100);
    nav.onPop(f.userBack());
    expect(hint).toHaveBeenCalledTimes(2);
  });

  it("an open panel closes first and does not trigger the hint", () => {
    const f = fakeHistory();
    const nav = createBackNav(f.h);
    const hint = vi.fn();
    nav.enableExitGuard(hint);
    const close = vi.fn();
    nav.openPanel(close);
    nav.onPop(f.userBack()); // onto the guard entry
    expect(close).toHaveBeenCalledTimes(1);
    expect(hint).not.toHaveBeenCalled();
  });

  it("moving between router screens above the guard never shows the hint", () => {
    const f = fakeHistory();
    const nav = createBackNav(f.h);
    const hint = vi.fn();
    nav.enableExitGuard(hint);
    f.h.pushState({ idx: 1 }, "");
    f.h.pushState({ idx: 2 }, "");
    nav.onPop(f.userBack());
    nav.onPop(f.userBack()); // onto the guard itself
    expect(hint).not.toHaveBeenCalled();
  });
});
