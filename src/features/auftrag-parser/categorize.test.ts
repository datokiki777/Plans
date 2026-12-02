import { describe, expect, it } from "vitest";
import type { ParserRule } from "@/entities/parser-rule";
import type { AuftragRow } from "./types";
import { autoCategorize, categorizeRow, doorTypeLabel, extractDimension, orderByCategory } from "./categorize";

function row(partial: Partial<AuftragRow>): AuftragRow {
  return { nr: 1, id: "", name: "", unit: "", qty: 0, ...partial };
}

function rule(partial: Partial<ParserRule> & Pick<ParserRule, "kind" | "pattern">): ParserRule {
  return {
    id: crypto.randomUUID(),
    replacement: null,
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
    ...partial
  };
}

describe("autoCategorize", () => {
  it("recognizes a Duschtasse position by its dimension", () => {
    expect(autoCategorize("Duschtasse 170x76 cm")).toBe("duschtasse");
  });

  it("does not mistake the Duschtasse's own drain accessory for the tray itself", () => {
    expect(autoCategorize("Duschtassensiphon")).toBeNull();
  });

  it("recognizes a glass wall position", () => {
    expect(autoCategorize("Festglas / Seitenwand 70 cm")).toBe("glas");
  });

  it("does not mistake the glass's stabilizer bracket for the glass itself", () => {
    expect(autoCategorize("Stabilisator für Festglas")).toBeNull();
  });

  it("recognizes a hinge/door element (Schwenkelement) as kari", () => {
    expect(autoCategorize("Schwenkelement 30 cm für Festglas / Seitenwand neu")).toBe("kari");
  });

  it("recognizes a Doppelflügeltür as kari", () => {
    expect(autoCategorize("Doppelflügeltür 100 cm")).toBe("kari");
  });

  it("returns null for anything else", () => {
    expect(autoCategorize("XPS Platte Styrodur 20mm 120x60cm")).toBeNull();
  });

  it("does not mistake German words ending in plain '-tur' (no umlaut) for a door", () => {
    // Regression: these real position names all end in "-tur" and used to
    // false-match an overly broad door regex.
    expect(autoCategorize("Ablaufgarnitur für Waschbecken mit Überlauf")).toBeNull();
    expect(autoCategorize("Waschtischarmatur")).toBeNull();
    expect(autoCategorize("Thermomischbatterie")).toBeNull();
  });
});

describe("categorizeRow", () => {
  it("prefers a taught category rule over the automatic guess", () => {
    const r = row({ id: "GK500", name: "Glaskabine Modell 500" });
    expect(categorizeRow(r, [])).toBeNull();
    const taught = categorizeRow(r, [rule({ kind: "category", pattern: "gk500", replacement: "kari" })]);
    expect(taught).toBe("kari");
  });

  it("falls back to the automatic guess when no rule matches", () => {
    const r = row({ name: "Duschtasse 100x80 cm" });
    expect(categorizeRow(r, [])).toBe("duschtasse");
  });
});

describe("extractDimension", () => {
  it("extracts and reformats an x-dimension", () => {
    expect(extractDimension("Duschtasse 170x76 cm")).toBe("170×76");
  });

  it("extracts a single dimension", () => {
    expect(extractDimension("Festglas / Seitenwand 70 cm")).toBe("70");
  });

  it("falls back to the raw name when no dimension is found", () => {
    expect(extractDimension("Doppelflügeltür")).toBe("Doppelflügeltür");
  });
});

describe("orderByCategory", () => {
  it("puts duschtasse rows first, glass+door rows next, and everything else after, keeping each group's relative order", () => {
    const rows = [
      row({ name: "XPS Platte Styrodur 20mm" }),
      row({ name: "Festglas / Seitenwand 70 cm" }),
      row({ name: "Duschtasse 170x76 cm" }),
      row({ name: "Haltegriff 80 cm" }),
      row({ name: "Doppelflügeltür 100 cm" })
    ];
    const ordered = orderByCategory(rows, []);
    expect(ordered.map((r) => r.name)).toEqual(["Duschtasse 170x76 cm", "Festglas / Seitenwand 70 cm", "Doppelflügeltür 100 cm", "XPS Platte Styrodur 20mm", "Haltegriff 80 cm"]);
  });
});

describe("doorTypeLabel", () => {
  it("labels a Doppelflügeltür as a western door", () => {
    expect(doorTypeLabel("Doppelflügeltür 100 cm")).toBe("ვესტერნი კარი");
  });

  it("labels anything else as a plain door", () => {
    expect(doorTypeLabel("Schwenkelement 30 cm für Festglas / Seitenwand neu")).toBe("კარი");
  });
});
