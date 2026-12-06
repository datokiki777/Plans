import type { ParserRule } from "@/entities/parser-rule";
import { findMatchingRule } from "./rules";

/**
 * The three item types the "დატვირთვის ტექსტი" (loading text) tab singles
 * out per job - everything else (panels, fittings, etc.) stays in the
 * regular merged "შედეგი" list untouched.
 */
export type AuftragCategory = "duschtasse" | "glas" | "kari";

export const CATEGORY_LABELS: Record<AuftragCategory, string> = {
  duschtasse: "დუშთასე",
  glas: "შუშა",
  kari: "კარი"
};

/**
 * Recognizes a position's category from its own name alone, from every
 * naming pattern seen across the 6 real sample PDFs so far:
 *  - "Duschtasse 170x76 cm"                              -> duschtasse
 *  - "Festglas / Seitenwand 70 cm"                       -> glas
 *  - "Schwenkelement 30 cm für Festglas / Seitenwand..." -> kari (hinge)
 *  - "Doppelflügeltür 100 cm"                            -> kari (door)
 * Deliberately excludes near-miss names that are accessories, not the
 * item itself: "Duschtassensiphon" (a drain, not the tray) and
 * "Stabilisator für Festglas" (a bracket, not the glass).
 */
export function autoCategorize(name: string): AuftragCategory | null {
  if (/duschtasse\s*\d/i.test(name)) return "duschtasse";
  // "tür" (with its umlaut) only - plenty of unrelated German words end in
  // plain "-tur" (Armatur, Garnitur, Ablaufgarnitur...) and would otherwise
  // false-match.
  if (/schwenkelement|tür/i.test(name)) return "kari";
  if (/^festglas\s*\/\s*seitenwand\s+\d/i.test(name.trim())) return "glas";
  return null;
}

/** A taught "category" rule always wins over the name-based guess, so the
 * user can correct a future PDF that phrases something differently.
 * Takes just id/name (not the full AuftragRow) so it also works directly
 * on an AggregatedRow from the "შედეგი" tab's "კატეგორია" button. */
export function categorizeRow(row: { id: string; name: string }, rules: ParserRule[]): AuftragCategory | null {
  const taught = findMatchingRule(rules, "category", row.id, row.name);
  if (taught?.replacement) return taught.replacement as AuftragCategory;
  return autoCategorize(row.name);
}

/** "170x76 cm" -> "170×76". Falls back to the raw name if the dimension
 * can't be found (so a recognized-but-oddly-worded row never disappears
 * silently from the generated text). */
export function extractDimension(name: string): string {
  const match = /(\d+(?:[.,]\d+)?\s*x\s*\d+(?:[.,]\d+)?|\d+(?:[.,]\d+)?)\s*cm/i.exec(name);
  if (!match?.[1]) return name.trim();
  return match[1].replace(/\s*x\s*/i, "×");
}

/** The Georgian door-type word to put between the "კარი:" heading and a
 * "kari" item's dimension - the one piece of this format that isn't
 * derivable from the PDF text itself. A plain door has no extra word
 * ("" - the heading already says კარი, so repeating it read as
 * "კარი: კარი 40სმ."), and a new/unknown door name falls back to that
 * rather than guessing a wrong label. */
export function doorTypeLabel(name: string): string {
  return /doppelflügeltür/i.test(name) ? "ვესტერნი" : "";
}
