import { describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

// The real pdfjs-dist worker wiring (Vite's `?url` import) only makes sense
// in a bundled browser build. For these tests we substitute a Node-friendly
// worker path so getDocument() runs against the exact same parsing code as
// production, just without the bundler-specific plumbing - see
// pdfjsLoader.ts's own comment.
vi.mock("./pdfjsLoader", async () => {
  const pdfjsLib = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const workerUrl = await import.meta.resolve("pdfjs-dist/legacy/build/pdf.worker.mjs");
  pdfjsLib.GlobalWorkerOptions.workerSrc = fileURLToPath(workerUrl);
  return { getPdfjs: async () => pdfjsLib };
});

const { parseAuftragBuffer } = await import("./parser");

const FIXTURES_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), "__fixtures__");

function loadFixture(name: string): Uint8Array {
  return new Uint8Array(readFileSync(path.join(FIXTURES_DIR, name)));
}

describe("parseAuftragBuffer", () => {
  it("extracts all 22 positions from the sample PDF, including empty ID/Einheit cells and wrapped lines", async () => {
    const data = loadFixture("sample-22-rows.pdf");
    const result = await parseAuftragBuffer(data, "sample-22-rows.pdf");

    expect(result.rows).toHaveLength(22);
    expect(result.rows.map((r) => r.nr)).toEqual(Array.from({ length: 22 }, (_, i) => i + 1));

    // Empty ID cell ("Pauschale Verkaufspreis" has no ID in the PDF at all).
    expect(result.rows[0]).toMatchObject({ id: "", name: "Pauschale Verkaufspreis", unit: "Pauschale", qty: 7.86 });

    // Empty Einheit cell.
    expect(result.rows[3]).toMatchObject({ id: "DWFUSS", name: "Stelzlager Fuß Duschwanne", unit: "", qty: 19 });

    // Einheit wraps mid-word across two lines ("Quadratm" + "eter") - same
    // ID/name appearing twice in one file, each with its own quantity.
    expect(result.rows[13]).toMatchObject({ id: "WPA93", name: "Wandpaneel Ampara", unit: "Quadratmeter", qty: 11.19 });
    expect(result.rows[14]).toMatchObject({ id: "WPA93", name: "Wandpaneel Ampara", unit: "Quadratmeter", qty: 1.204 });

    // ID wraps across two lines, joined with a space ("PVC-Leiste 10x10mm" + "2m").
    expect(result.rows[19]).toMatchObject({ id: "PVC-Leiste 10x10mm 2m", unit: "Stück", qty: 6.86 });

    // ID wraps across two lines with a different second word ("Zaubersilikon weiß" + "RAL9010").
    expect(result.rows[21]).toMatchObject({ id: "Zaubersilikon weiß RAL9010", name: "Parasilico Weiß", unit: "Kartusche", qty: 1.36 });

    expect(result.meta).toEqual({
      fileName: "sample-22-rows.pdf",
      adresse: "Gundelsheimer Straße 12 90449 Nürnberg",
      kunde: "Korgel",
      sachbearbeiter: "Stefanie Fritz",
      vertriebler: "Marco Prölß",
      kontakt: "Korgel / Gundelsheimer Straße 12 / 90449 Nürnberg / 0170 660 6425"
    });
  });

  it("extracts all 21 positions from the second sample PDF and stops at the Notizen section", async () => {
    const data = loadFixture("sample-21-rows.pdf");
    const result = await parseAuftragBuffer(data, "sample-21-rows.pdf");

    expect(result.rows).toHaveLength(21);
    // A row whose ID itself wraps across two lines ("Parabond" + "Transparent").
    expect(result.rows[10]).toMatchObject({ id: "Parabond Transparent", name: "Parabond Transparent Glaskleber", unit: "Kartusche", qty: 0.1 });
    // Never leaks the Notizen section's own "#"-numbered rows (which restart at 1) as material rows.
    expect(result.rows.every((r) => r.name !== "" || r.id !== "")).toBe(true);
  });

  it("extracts all 49 positions from a real 3-page order, where each page repeats its own footer", async () => {
    // Regression test: this template prints its own "Badelix GmbH..." footer
    // at the bottom of EVERY page (not just once at the true end), which
    // used to make the parser stop right after page 1 (20 of 49 rows).
    const data = loadFixture("sample-49-rows-multipage.pdf");
    const result = await parseAuftragBuffer(data, "sample-49-rows-multipage.pdf");

    expect(result.rows).toHaveLength(49);
    expect(result.rows.map((r) => r.nr)).toEqual(Array.from({ length: 49 }, (_, i) => i + 1));

    // Row 20 sits right before the page 1/2 boundary; its ID wraps onto page 2
    // ("Ablaufgarnitur POP" + "UP") immediately after that page's own footer -
    // confirms the footer is skipped rather than swallowed as a continuation.
    expect(result.rows[19]).toMatchObject({ id: "Ablaufgarnitur POP UP", name: "Ablaufgarnitur für Waschbecken mit Überlauf", unit: "Stück", qty: 1 });
    // First row of page 2.
    expect(result.rows[20]).toMatchObject({ id: "", name: "Eckventil", unit: "Stück", qty: 2 });
    // Last row, on page 3, correctly reached past page 3's own footer too.
    expect(result.rows[48]).toMatchObject({ id: "Duschtassensiphon", name: "Duschtassensiphon", qty: 1 });

    expect(result.meta).toEqual({
      fileName: "sample-49-rows-multipage.pdf",
      adresse: "Mittelbreite 33 38446 Wolfsburg",
      kunde: "Uwe Wichmann",
      sachbearbeiter: "Stefanie Fritz",
      vertriebler: "Frank Gottwald",
      kontakt: "Uwe Wichmann / Mittelbreite 33 / 38446 Wolfsburg / 05363989018"
    });
  });
});
