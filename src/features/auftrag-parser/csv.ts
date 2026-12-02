import type { AggregatedRow } from "./types";

function csvCell(value: string): string {
  if (/[",\n]/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

/** UTF-8 BOM prefix so Excel (which guesses ANSI otherwise) renders Georgian
 * text correctly instead of mojibake. */
export function buildCsv(rows: AggregatedRow[]): string {
  const header = ["დასახელება", "ერთეული", "რაოდენობა"].map(csvCell).join(",");
  const lines = rows.map((r) => [csvCell(r.name || r.id), csvCell(r.unit), csvCell(String(r.qty))].join(","));
  return `﻿${[header, ...lines].join("\r\n")}`;
}

/**
 * The export the user actually loads a truck by: the Duschtasse and
 * glass+door lines first, in client/job order (see loadingText.ts - every
 * job gets a line, even an empty one, so the numbering always lines up
 * with the physical order), then a blank row, then the rest of the
 * material as an ordinary name/unit/qty table. Duschtasse/glass/door
 * positions are represented only here, as their numbered line - not
 * duplicated again in the plain table below.
 */
export function buildLoadingCsv(duschtasseLines: string[], glasKariLines: string[], rest: AggregatedRow[]): string {
  const header = ["დასახელება", "ერთეული", "რაოდენობა"].map(csvCell).join(",");
  const textLine = (text: string) => `${csvCell(text)},,`;
  const restLines = rest.map((r) => [csvCell(r.name || r.id), csvCell(r.unit), csvCell(String(r.qty))].join(","));
  const lines = [...duschtasseLines.map(textLine), ",,", ...glasKariLines.map(textLine), ",,", ...restLines];
  return `﻿${[header, ...lines].join("\r\n")}`;
}

export function downloadCsv(filename: string, csv: string): void {
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(a.href);
}
