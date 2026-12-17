import { create } from "zustand";
import type { FileParseResult } from "./types";

type Tab = "result" | "loading-text" | "rules";

/** A "+ სხვა" file - opened for on-screen viewing only (never parsed), so a
 * job's other paperwork/photos can be read alongside the parsed PDF's data
 * while filling in a new job. `id` is a stable key for React/removal,
 * independent of the file's own name (two files can share a name).
 * `pageIndex` is a PDF's current page (ignored for images) - kept here
 * rather than as local state inside the viewer component so it survives
 * navigating away and back, the same as everything else on this page. */
export interface ReferenceFile {
  id: string;
  file: File;
  pageIndex: number;
}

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
  /** "+ სხვა" reference files (see ReferenceFile) - kept separately from
   * `files` since these are never parsed, only viewed. */
  refFiles: ReferenceFile[];
  setRefFiles: (updater: ReferenceFile[] | ((prev: ReferenceFile[]) => ReferenceFile[])) => void;
  /** "დანარჩენი მასალა" lines the user has ticked off (shown struck through),
   * keyed by the line's own text. Kept here so the ticks survive navigating
   * away and back, like everything else on this page; cleared when the last
   * parsed file is removed (i.e. when starting on a new job). */
  checkedRest: string[];
  toggleRest: (line: string) => void;
}

export const useAuftragParserStore = create<AuftragParserState>()((set) => ({
  files: [],
  tab: "result",
  setFiles: (updater) =>
    set((state) => {
      const files = typeof updater === "function" ? updater(state.files) : updater;
      return files.length === 0 ? { files, checkedRest: [] } : { files };
    }),
  setTab: (tab) => set({ tab }),
  scrollY: 0,
  setScrollY: (value) => set({ scrollY: value }),
  refFiles: [],
  setRefFiles: (updater) =>
    set((state) => ({ refFiles: typeof updater === "function" ? updater(state.refFiles) : updater })),
  checkedRest: [],
  toggleRest: (line) =>
    set((state) => ({
      checkedRest: state.checkedRest.includes(line)
        ? state.checkedRest.filter((l) => l !== line)
        : [...state.checkedRest, line]
    }))
}));
