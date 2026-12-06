import { create } from "zustand";
import type { JobFormValues } from "@/entities/job";

interface JobFormDraftState {
  /** Which target `values` currently belongs to - a job id, or "new" for
   * a brand-new job. Lets JobForm tell "still the same in-progress job -
   * keep what's already typed" apart from "a genuinely different job was
   * opened - load its own values instead", across remounts caused by
   * navigating to another route (e.g. "ამოკითხვა") and back, which would
   * otherwise reset the form to blank/defaults. */
  loadedKey: string | null;
  values: JobFormValues | null;
  setValues: (values: JobFormValues) => void;
  /** (Re)loads the draft for `key`, replacing everything. Call only when
   * `key` differs from the current `loadedKey` - see above. */
  load: (key: string, values: JobFormValues) => void;
  /** Clears the draft entirely - called after a successful save, so the
   * next brand-new job starts from a clean slate. */
  clear: () => void;
  /** Whether the Jobs page's "+ ახალი" dialog should currently be shown -
   * lets it reopen itself automatically after navigating away (e.g. to
   * "ამოკითხვა") and back, the same way the parser page and the loading
   * list dialog already do, instead of just staying closed. */
  isNewJobOpen: boolean;
  openNewJob: () => void;
  closeNewJob: () => void;
  /** Same idea for editing an EXISTING job from its detail page: the id of
   * the job whose "რედაქტ." dialog is currently open (null = none). Keyed
   * by id so returning to a different job's page doesn't pop open some
   * other job's dialog. */
  editingJobId: string | null;
  openEditJob: (jobId: string) => void;
  closeEditJob: () => void;
  /** The dialog body's scroll position, persisted the same way as the
   * field values - so navigating away (e.g. to "ამოკითხვა") and back
   * resumes at the same spot instead of jumping back to the top. */
  scrollTop: number;
  setScrollTop: (value: number) => void;
}

export const useJobFormDraftStore = create<JobFormDraftState>()((set) => ({
  loadedKey: null,
  values: null,
  setValues: (values) => set({ values }),
  load: (key, values) => set({ loadedKey: key, values, scrollTop: 0 }),
  clear: () => set({ loadedKey: null, values: null, scrollTop: 0 }),
  isNewJobOpen: false,
  openNewJob: () => set({ isNewJobOpen: true }),
  closeNewJob: () => set({ isNewJobOpen: false }),
  editingJobId: null,
  openEditJob: (jobId) => set({ editingJobId: jobId }),
  closeEditJob: () => set({ editingJobId: null }),
  scrollTop: 0,
  setScrollTop: (value) => set({ scrollTop: value })
}));
