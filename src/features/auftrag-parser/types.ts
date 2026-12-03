/** One row of the "Material" table inside a single Auftraginformation PDF,
 * exactly as printed (before any rule is applied). `nr` is the PDF's own
 * row number, kept only for debugging/traceability - never used as part of
 * an aggregation key (two different PDFs both have a "row 1"). */
export interface AuftragRow {
  nr: number;
  id: string;
  name: string;
  unit: string;
  qty: number;
}

export interface AuftragMeta {
  fileName: string;
  adresse: string;
  kunde: string;
  sachbearbeiter: string;
  vertriebler: string;
  /** Best-effort raw text of the "Kunde" block's phone number(s) - usually
   * one, sometimes two (landline/mobile), never under one consistent label
   * in the source PDF, so it's captured as-is rather than split into
   * separate fields. The PDF repeats the customer's name/address here too
   * (it prints the "Ansprechpartner" and "Kunde" columns side by side) and
   * may include an email - both are filtered out, since `kunde`/`adresse`
   * already cover the name/address and the email isn't needed. */
  kontakt: string;
}

export interface ParsedAuftrag {
  meta: AuftragMeta;
  rows: AuftragRow[];
}

/** One selected file's outcome - shown in the file list so the user can see
 * at a glance which PDFs parsed fine and which didn't (and why). */
export type FileParseResult =
  | { status: "ok"; parsed: ParsedAuftrag }
  | { status: "error"; fileName: string; message: string };

/** A single file's contribution to an aggregated group - what the
 * "row tap -> see which file contributed how much" breakdown shows. */
export interface AggregatedSource {
  fileName: string;
  qty: number;
}

/** One line of the final, merged/summed result table. `hidden` is true when
 * an "ignore" rule matched this group - it's still computed (so toggling
 * "show hidden" doesn't require re-parsing), just filtered out of the
 * default view. */
export interface AggregatedRow {
  key: string;
  id: string;
  name: string;
  unit: string;
  qty: number;
  hidden: boolean;
  sources: AggregatedSource[];
}
