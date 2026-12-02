import type { ParserRule } from "@/entities/parser-rule";
import type { ParsedAuftrag } from "./types";
import { categorizeRow, doorTypeLabel, extractDimension } from "./categorize";

/**
 * Builds the two numbered lists for the "დატვირთვის ტექსტი" tab, one line
 * per selected file IN THE ORDER GIVEN (the user controls that order via
 * the up/down arrows on the file list) - unlike the "შედეგი" tab, this
 * never sums or merges across files: each job/PDF keeps its own line.
 *
 * A job missing an item entirely (e.g. no door was ordered) still gets its
 * line number - it just omits the missing part, matching how დავით writes
 * these lists by hand. A job with NEITHER a glas NOR a kari item is left
 * out of the second list entirely (nothing to number there).
 */
export function buildLoadingText(files: ParsedAuftrag[], rules: ParserRule[]): { duschtasse: string; glasKari: string } {
  const duschtasseLines: string[] = [];
  const glasKariLines: string[] = [];

  files.forEach((file, i) => {
    const n = i + 1;
    const duschtasseRow = file.rows.find((r) => categorizeRow(r, rules) === "duschtasse");
    if (duschtasseRow) {
      duschtasseLines.push(`${n}. ${extractDimension(duschtasseRow.name)} სმ.`);
    }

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
      kariPart = `კარი: ${label} ${dims}სმ. ${ids}`;
    }

    if (glasPart && kariPart) {
      glasKariLines.push(`${n}. ${glasPart} — ${kariPart}`);
    } else if (glasPart || kariPart) {
      glasKariLines.push(`${n}. ${glasPart || kariPart}`);
    }
  });

  return {
    duschtasse: duschtasseLines.join("\n"),
    glasKari: glasKariLines.join("\n")
  };
}
