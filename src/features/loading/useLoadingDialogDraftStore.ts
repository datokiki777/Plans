import { create } from "zustand";
import type { LoadingCategory } from "@/entities/loading-item";

export interface LoadingDraftRow {
  key: string; // client-side only, for React list keys
  name: string;
  note: string;
  quantity: string;
  doorInfo: string;
  checked: boolean;
}

export function emptyLoadingDraftRow(): LoadingDraftRow {
  return { key: crypto.randomUUID(), name: "", note: "", quantity: "", doorInfo: "", checked: false };
}

export type LoadingDraftsByCategory = Record<LoadingCategory, LoadingDraftRow[]>;

function emptyDrafts(): LoadingDraftsByCategory {
  return { trays: [], glass: [], panels: [], extras: [] };
}

interface LoadingDialogDraftState {
  /** Which list this in-progress draft belongs to: an existing list's id,
   * or "new" for an unsaved one. Lets the dialog tell "still the same
   * in-progress list - keep what's already here" apart from "a genuinely
   * different list was opened - reload its own data instead", across
   * remounts caused by navigating to another route (e.g. "ამოკითხვა")
   * and back, which would otherwise wipe whatever the user had typed. */
  loadedKey: string | null;
  groupId: string;
  title: string;
  loadingDate: string;
  mapsLink: string;
  specialNote: string;
  drafts: LoadingDraftsByCategory;
  setGroupId: (value: string) => void;
  setTitle: (value: string) => void;
  setLoadingDate: (value: string) => void;
  setMapsLink: (value: string) => void;
  setSpecialNote: (value: string) => void;
  setDrafts: (updater: LoadingDraftsByCategory | ((prev: LoadingDraftsByCategory) => LoadingDraftsByCategory)) => void;
  /** (Re)loads the draft for `key`, replacing everything. Call only when
   * `key` differs from the current `loadedKey` - see above. */
  load: (
    key: string,
    initial: {
      groupId: string;
      title: string;
      loadingDate: string;
      mapsLink: string;
      specialNote: string;
      drafts: LoadingDraftsByCategory;
    }
  ) => void;
  /** Clears the draft entirely - called after a successful save, so the
   * next brand-new list starts from a clean slate rather than resuming
   * whatever was just submitted. */
  clear: () => void;
  /** Whether the dialog should currently be shown, and for what: "new",
   * an existing list's id, or null (closed). Lets the Loading page reopen
   * the dialog automatically, in the right mode, after navigating away
   * (e.g. to "ამოკითხვა") and back, instead of it just staying closed. */
  openTarget: "new" | string | null;
  setOpenTarget: (target: "new" | string | null) => void;
  /** The dialog body's scroll position, persisted the same way as the
   * fields - so navigating away (e.g. to "ამოკითხვა") and back resumes
   * at the same spot instead of jumping back to the top. */
  scrollTop: number;
  setScrollTop: (value: number) => void;
}

export const useLoadingDialogDraftStore = create<LoadingDialogDraftState>()((set) => ({
  loadedKey: null,
  groupId: "",
  title: "",
  loadingDate: "",
  mapsLink: "",
  specialNote: "",
  drafts: emptyDrafts(),
  setGroupId: (value) => set({ groupId: value }),
  setTitle: (value) => set({ title: value }),
  setLoadingDate: (value) => set({ loadingDate: value }),
  setMapsLink: (value) => set({ mapsLink: value }),
  setSpecialNote: (value) => set({ specialNote: value }),
  setDrafts: (updater) => set((state) => ({ drafts: typeof updater === "function" ? updater(state.drafts) : updater })),
  load: (key, initial) => set({ loadedKey: key, scrollTop: 0, ...initial }),
  clear: () =>
    set({
      loadedKey: null,
      groupId: "",
      title: "",
      loadingDate: "",
      mapsLink: "",
      specialNote: "",
      drafts: emptyDrafts(),
      scrollTop: 0
    }),
  openTarget: null,
  setOpenTarget: (openTarget) => set({ openTarget }),
  scrollTop: 0,
  setScrollTop: (value) => set({ scrollTop: value })
}));
