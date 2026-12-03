import { create } from "zustand";
import type { FileParseResult } from "./types";

type Tab = "result" | "loading-text" | "rules";

/**
 * In-progress state for the "ამოკითხვა" (Auftrag parser) page, lifted out
 * of the route component's local state so it survives navigating away
 * (e.g. to "დატვირთვა" to copy a measurement into a loading list) and
 * back, instead of resetting every time the route remounts. Deliberately
 * NOT persisted to localStorage - this is meant to outlive navigation
 * within the running app, not a full close/reopen.
 */
interface AuftragParserState {
  files: FileParseResult[];
  tab: Tab;
  setFiles: (updater: FileParseResult[] | ((prev: FileParseResult[]) => FileParseResult[])) => void;
  setTab: (tab: Tab) => void;
  /** Page scroll position (this page scrolls the whole window, not an
   * inner container) - persisted the same way as `files`/`tab`, so
   * returning from another route (e.g. "დატვირთვა") resumes at the same
   * spot in e.g. "დატვირთვის ტექსტი" instead of jumping back to the top. */
  scrollY: number;
  setScrollY: (value: number) => void;
}

export const useAuftragParserStore = create<AuftragParserState>()((set) => ({
  files: [],
  tab: "result",
  setFiles: (updater) =>
    set((state) => ({ files: typeof updater === "function" ? updater(state.files) : updater })),
  setTab: (tab) => set({ tab }),
  scrollY: 0,
  setScrollY: (value) => set({ scrollY: value })
}));
