import { describe, expect, it } from "vitest";
import type { AuftragMeta, AuftragRow, ParsedAuftrag } from "./types";
import { buildClientLines, buildLoadingTextLines } from "./loadingText";

function row(partial: Partial<AuftragRow>): AuftragRow {
  return { nr: 1, id: "", name: "", unit: "", qty: 0, ...partial };
}

function file(fileName: string, rows: AuftragRow[], meta: Partial<AuftragMeta> = {}): ParsedAuftrag {
  return { meta: { fileName, adresse: "", kunde: "", sachbearbeiter: "", vertriebler: "", kontakt: "", ...meta }, rows };
}

describe("buildLoadingTextLines", () => {
  it("numbers each job by its position in the given file order, one line per file", () => {
    const files = [file("a.pdf", [row({ name: "Duschtasse 170x76 cm" })]), file("b.pdf", [row({ name: "Duschtasse 140x90 cm" })])];
    const { duschtasseLines } = buildLoadingTextLines(files, []);
    expect(duschtasseLines).toEqual(["1. 170×76 სმ.", "2. 140×90 სმ."]);
  });

  it("combines a single glass with its door on one line, separated by an em dash", () => {
    const files = [file("a.pdf", [row({ id: "SPPK70", name: "Festglas / Seitenwand 70 cm" }), row({ id: "W30JE-195-6", name: "Schwenkelement 30 cm für Festglas / Seitenwand neu" })])];
    const { glasKariLines } = buildLoadingTextLines(files, []);
    expect(glasKariLines).toEqual(["1. შუშა 70სმ. SPPK70 — კარი: კარი 30სმ. W30JE-195-6"]);
  });

  it("labels a Doppelflügeltür as a western door", () => {
    const files = [file("a.pdf", [row({ id: "SPPK80", name: "Festglas / Seitenwand 80 cm" }), row({ id: "PK2-10-95", name: "Doppelflügeltür 100 cm" })])];
    const { glasKariLines } = buildLoadingTextLines(files, []);
    expect(glasKariLines).toEqual(["1. შუშა 80სმ. SPPK80 — კარი: ვესტერნი კარი 100სმ. PK2-10-95"]);
  });

  it("combines two glass panes into one line without a door", () => {
    const files = [file("a.pdf", [row({ id: "SPPK90", name: "Festglas / Seitenwand 90 cm" }), row({ id: "SPPK50", name: "Festglas / Seitenwand 50 cm" })])];
    const { glasKariLines } = buildLoadingTextLines(files, []);
    expect(glasKariLines).toEqual(["1. შუშა 2ც. 90 და 50სმ. SPPK90 / SPPK50"]);
  });

  it("keeps every job numbered 1..N, even when a job has no glass, only a door-less glass, or neither - the numbering tracks physical loading order, not which jobs have something", () => {
    const files = [
      file("a.pdf", [row({ id: "SPPK70", name: "Festglas / Seitenwand 70 cm" })]), // job 1: glass only
      file("b.pdf", [row({ name: "irrelevant material" })]), // job 2: neither -> number alone
      file("c.pdf", [row({ id: "W40JE-195-6", name: "Schwenkelement 40 cm für Festglas / Seitenwand neu" })]) // job 3: door only
    ];
    const { glasKariLines } = buildLoadingTextLines(files, []);
    expect(glasKariLines).toEqual(["1. შუშა 70სმ. SPPK70", "2.", "3. კარი: კარი 40სმ. W40JE-195-6"]);
  });

  it("keeps a job's duschtasse line number even when that job has none", () => {
    const files = [file("a.pdf", [row({ name: "Duschtasse 170x76 cm" })]), file("b.pdf", [row({ name: "irrelevant material" })])];
    const { duschtasseLines } = buildLoadingTextLines(files, []);
    expect(duschtasseLines).toEqual(["1. 170×76 სმ.", "2."]);
  });
});

describe("buildClientLines", () => {
  it("numbers each job by its position, combining name/address/contact with an em dash", () => {
    const files = [
      file("a.pdf", [], { kunde: "Uwe Wichmann", adresse: "Mittelbreite 33 38446 Wolfsburg", kontakt: "05363989018" }),
      file("b.pdf", [], { kunde: "Korgel", adresse: "Gundelsheimer Straße 12 90449 Nürnberg", kontakt: "0170 660 6425" })
    ];
    expect(buildClientLines(files)).toEqual([
      "1. Uwe Wichmann — Mittelbreite 33 38446 Wolfsburg — 05363989018",
      "2. Korgel — Gundelsheimer Straße 12 90449 Nürnberg — 0170 660 6425"
    ]);
  });

  it("drops whichever part is blank rather than leaving a stray dash, and keeps the number even with nothing at all", () => {
    const files = [file("a.pdf", [], { kunde: "Korgel" }), file("b.pdf", [])];
    expect(buildClientLines(files)).toEqual(["1. Korgel", "2."]);
  });
});
