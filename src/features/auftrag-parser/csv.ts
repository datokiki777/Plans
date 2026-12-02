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
