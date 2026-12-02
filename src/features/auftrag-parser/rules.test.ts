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

  it("an ignore rule hides the whole aggregated group", () => {
    const rows = [row({ id: "", name: "Rabatt", unit: "Pauschale", qty: 1 })].map((r) => applyRules(r, [rule({ kind: "ignore", pattern: "rabatt" })]));
    const group = aggregateRows([{ fileName: "a.pdf", rows }])[0];
    expect(group).toBeDefined();
    expect(group?.hidden).toBe(true);
  });
});
