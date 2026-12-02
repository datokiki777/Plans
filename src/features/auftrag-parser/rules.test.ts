import { describe, expect, it } from "vitest";
import type { ParserRule } from "@/entities/parser-rule";
import type { AuftragRow } from "./types";
import { aggregateRows, applyRules } from "./rules";

function rule(partial: Partial<ParserRule> & Pick<ParserRule, "kind" | "pattern">): ParserRule {
  return {
    id: crypto.randomUUID(),
    replacement: null,
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
    ...partial
  };
}

function row(partial: Partial<AuftragRow>): AuftragRow {
  return { nr: 1, id: "", name: "", unit: "", qty: 0, ...partial };
}

describe("applyRules", () => {
  it("marks a row hidden when an ignore rule's pattern matches id+name (case-insensitively)", () => {
    const r = row({ id: "", name: "Rabatt" });
    const cleaned = applyRules(r, [rule({ kind: "ignore", pattern: "RABATT" })]);
    expect(cleaned.hidden).toBe(true);
  });

  it("does not hide a row when no rule matches", () => {
    const r = row({ id: "F123", name: "Stabilisator für Festglas" });
    const cleaned = applyRules(r, [rule({ kind: "ignore", pattern: "rabatt" })]);
    expect(cleaned.hidden).toBe(false);
  });

  it("merge rule replaces the name (so aggregation groups aliases under the canonical name)", () => {
    const r = row({ id: "WPA93", name: "Wandpaneel Ampara Sonderfarbe" });
    const cleaned = applyRules(r, [rule({ kind: "merge", pattern: "wpa93", replacement: "Wandpaneel Ampara" })]);
    expect(cleaned.name).toBe("Wandpaneel Ampara");
  });

  it("rename rule corrects a mis-worded name, unit rule corrects the unit", () => {
    const r = row({ id: "XYZ", name: "tipo" });
    const cleaned = applyRules(r, [
      rule({ kind: "rename", pattern: "tipo", replacement: "Typo" }),
      rule({ kind: "unit", pattern: "xyz", replacement: "Stück" })
    ]);
    expect(cleaned.name).toBe("Typo");
    expect(cleaned.unit).toBe("Stück");
  });

  it("never mutates the original row", () => {
    const r = row({ id: "A", name: "B" });
    applyRules(r, [rule({ kind: "rename", pattern: "b", replacement: "C" })]);
    expect(r.name).toBe("B");
  });
});

describe("aggregateRows", () => {
  it("groups same id+unit within one file and sums quantities without float drift", () => {
    const cleaned = [row({ id: "WPA93", name: "Wandpaneel Ampara", unit: "Quadratmeter", qty: 11.19 }), row({ id: "WPA93", name: "Wandpaneel Ampara", unit: "Quadratmeter", qty: 1.204 })].map(
      (r) => applyRules(r, [])
    );

    const group = aggregateRows([{ fileName: "a.pdf", rows: cleaned }])[0];
    expect(group).toBeDefined();
    expect(group?.qty).toBe(12.394);
    expect(group?.sources).toEqual([{ fileName: "a.pdf", qty: 12.394 }]);
  });

  it("groups the same position across multiple files and keeps a per-file breakdown", () => {
    const fileA = [row({ id: "XPS", name: "XPS Platte Styrodur 20mm", unit: "Stück", qty: 3 })].map((r) => applyRules(r, []));
    const fileB = [row({ id: "XPS", name: "XPS Platte Styrodur 20mm", unit: "Stück", qty: 3 })].map((r) => applyRules(r, []));

    const group = aggregateRows([
      { fileName: "a.pdf", rows: fileA },
      { fileName: "b.pdf", rows: fileB }
    ])[0];
    expect(group).toBeDefined();
    expect(group?.qty).toBe(6);
    expect(group?.sources).toEqual([
      { fileName: "a.pdf", qty: 3 },
      { fileName: "b.pdf", qty: 3 }
    ]);
  });

  it("falls back to name as the grouping key when id is blank", () => {
    const rows = [row({ id: "", name: "Rabatt", unit: "Pauschale", qty: 1 }), row({ id: "", name: "Rabatt", unit: "Pauschale", qty: 2 })].map((r) => applyRules(r, []));
    const result = aggregateRows([{ fileName: "a.pdf", rows }]);
    expect(result).toHaveLength(1);
    expect(result[0]?.qty).toBe(3);
  });

  it("keeps different units of the same name as separate groups", () => {
    const rows = [row({ id: "X", name: "Dinge", unit: "Stück", qty: 1 }), row({ id: "X", name: "Dinge", unit: "Meter", qty: 2 })].map((r) => applyRules(r, []));
    const result = aggregateRows([{ fileName: "a.pdf", rows }]);
    expect(result).toHaveLength(2);
  });

  it("a merge rule alone does not unify two entries whose unit also differs (needs an accompanying unit rule)", () => {
    // Regression context: real PDFs sometimes leave the Einheit column
    // blank for a position that another PDF fills in - merging the name
    // alone still leaves them in separate groups, since unit is also part
    // of the aggregation key. See the next test for the full fix.
    const rows = [row({ id: "", name: "Eckventil", unit: "Stück", qty: 2 }), row({ id: "Eckventil", name: "Eckventil", unit: "", qty: 4 })].map((r) =>
      applyRules(r, [rule({ kind: "merge", pattern: "eckventil", replacement: "Eckventil" })])
    );
    const result = aggregateRows([{ fileName: "a.pdf", rows }]);
    expect(result).toHaveLength(2);
  });

  it("a merge rule together with a unit rule (as the UI now creates both together) fully unifies the two entries", () => {
    const rows = [row({ id: "", name: "Eckventil", unit: "Stück", qty: 2 }), row({ id: "Eckventil", name: "Eckventil", unit: "", qty: 4 })].map((r) =>
      applyRules(r, [rule({ kind: "merge", pattern: "eckventil", replacement: "Eckventil" }), rule({ kind: "unit", pattern: "eckventil", replacement: "Stück" })])
    );
    const result = aggregateRows([{ fileName: "a.pdf", rows }]);
    expect(result).toHaveLength(1);
    expect(result[0]?.qty).toBe(6);
  });

  it("a merge rule unifies two entries with the identical name but a mismatched ID (one PDF left the ID blank)", () => {
    // Regression: "Haltegriff 80 cm" from one PDF has id "HG80", the same
    // position from another PDF has a blank id - same name, but the
    // aggregation key prefers id over name, so merging (clicking
    // "გააერთიანე…" on the HG80 row, which creates a rule patterned on
    // its own id, "hg80") used to do nothing for that row's grouping.
    const rows = [row({ id: "HG80", name: "Haltegriff 80 cm", unit: "Stück", qty: 2 }), row({ id: "", name: "Haltegriff 80 cm", unit: "Stück", qty: 1 })].map((r) =>
      applyRules(r, [rule({ kind: "merge", pattern: "hg80", replacement: "Haltegriff 80 cm" })])
    );
    const result = aggregateRows([{ fileName: "a.pdf", rows }]);
    expect(result).toHaveLength(1);
    expect(result[0]?.qty).toBe(3);
  });

  it("an ignore rule hides the whole aggregated group", () => {
    const rows = [row({ id: "", name: "Rabatt", unit: "Pauschale", qty: 1 })].map((r) => applyRules(r, [rule({ kind: "ignore", pattern: "rabatt" })]));
    const group = aggregateRows([{ fileName: "a.pdf", rows }])[0];
    expect(group).toBeDefined();
    expect(group?.hidden).toBe(true);
  });
});
