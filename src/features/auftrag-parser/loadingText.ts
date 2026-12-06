import type { ParserRule } from "@/entities/parser-rule";
import type { ParsedAuftrag } from "./types";
import { categorizeRow, doorTypeLabel, extractDimension } from "./categorize";

/**
 * Builds the two numbered lists for the "დატვირთვის ტექსტი" tab and the CSV
 * export, one line per selected file IN THE ORDER GIVEN (the user controls
 * that order via the up/down arrows on the file list) - unlike the
 * "შედეგი" tab, this never sums or merges across files: each job/PDF keeps
 * its own line.
 *
 * Every job always gets a line, numbered 1..N matching the file order -
 * never skipped, even when that job has neither item - because the numbers
 * are read against the physical loading order (client 1's items, then
 * client 2's, ...), so a gap in the numbering would be read as a mistake
 * rather than "this client has nothing here". A job missing only part of
 * the glass+door line (e.g. no door was ordered) just omits that part.
 */
export function buildLoadingTextLines(files: ParsedAuftrag[], rules: ParserRule[]): { duschtasseLines: string[]; glasKariLines: string[] } {
  const duschtasseLines: string[] = [];
  const glasKariLines: string[] = [];

  files.forEach((file, i) => {
    const n = i + 1;
    const duschtasseRow = file.rows.find((r) => categorizeRow(r, rules) === "duschtasse");
    duschtasseLines.push(duschtasseRow ? `${n}. ${extractDimension(duschtasseRow.name)} სმ.` : `${n}.`);

    const glasRows = file.rows.filter((r) => categorizeRow(r, rules) === "glas");
    const kariRows = file.rows.filter((r) => categorizeRow(r, rules) === "kari");

    let glasPart = "";
    if (glasRows.length === 1) {
      const row = glasRows[0];
      if (row) glasPart = `შუშა ${extractDimension(row.name)}სმ. ${row.id}`;
    } else if (glasRows.length > 1) {
      const dims = glasRows.map((r) => extractDimension(r.name)).join(" და ");
      const ids = glasRows.map((r) => r.id).join(" / ");
      glasPart = `შუშა ${glasRows.length}ც. ${dims}სმ. ${ids}`;
    }

    let kariPart = "";
    if (kariRows.length > 0) {
      const label = doorTypeLabel(kariRows.map((r) => r.name).join(" "));
      const dims = kariRows.map((r) => extractDimension(r.name)).join(" / ");
      const ids = kariRows.map((r) => r.id).join(" / ");
      kariPart = `კარი: ${label ? `${label} ` : ""}${dims}სმ. ${ids}`;
    }

    const combined = glasPart && kariPart ? `${glasPart} — ${kariPart}` : glasPart || kariPart;
    glasKariLines.push(combined ? `${n}. ${combined}` : `${n}.`);
  });

  return { duschtasseLines, glasKariLines };
}

/**
 * One numbered line per selected file, in the same given order, with the
 * customer's name, address and raw contact info (see AuftragMeta.kontakt)
 * - so the client sequence is visible right where the duschtasse/glass+door
 * lines are read, without having to open each PDF again. Always one line
 * per file (never skipped), matching the convention above.
 */
export function buildClientLines(files: ParsedAuftrag[]): string[] {
  return files.map((file, i) => {
    const parts = [file.meta.kunde, file.meta.adresse, file.meta.kontakt].map((p) => p.trim()).filter(Boolean);
    return parts.length > 0 ? `${i + 1}. ${parts.join(" — ")}` : `${i + 1}.`;
  });
}
