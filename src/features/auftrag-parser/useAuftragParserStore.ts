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
}

export const useAuftragParserStore = create<AuftragParserState>()((set) => ({
  files: [],
  tab: "result",
  setFiles: (updater) =>
    set((state) => ({ files: typeof updater === "function" ? updater(state.files) : updater })),
  setTab: (tab) => set({ tab })
}));
