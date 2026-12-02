import { describe, expect, it } from "vitest";
import type { AggregatedRow } from "./types";
import { buildCsv, buildLoadingCsv } from "./csv";

function group(partial: Partial<AggregatedRow>): AggregatedRow {
  return { key: "k", id: "", name: "", unit: "", qty: 0, hidden: false, sources: [], ...partial };
}

describe("buildCsv", () => {
  it("starts with a UTF-8 BOM so Excel reads Georgian text correctly", () => {
    const csv = buildCsv([group({ name: "დუშტასე" })]);
    expect(csv.charCodeAt(0)).toBe(0xfeff);
  });

  it("quotes a field containing a comma", () => {
    const csv = buildCsv([group({ name: "Festglas, Seitenwand" })]);
    expect(csv).toContain('"Festglas, Seitenwand"');
  });

  it("includes a header row and one row per group", () => {
    const csv = buildCsv([group({ name: "A", unit: "Stück", qty: 3 }), group({ name: "B", unit: "Meter", qty: 1.5 })]);
    const lines = csv.replace("﻿", "").split("\r\n");
    expect(lines).toHaveLength(3);
    expect(lines[1]).toBe("A,Stück,3");
    expect(lines[2]).toBe("B,Meter,1.5");
  });
});

describe("buildLoadingCsv", () => {
  it("puts the numbered duschtasse and glas+kari lines first, a blank row between each section, then the rest as a normal table", () => {
    const csv = buildLoadingCsv(["1. 170×76 სმ.", "2."], ["1. შუშა 70სმ. SPPK70"], [group({ name: "Bodenpaneel Liverpool", qty: 7.966 })]);
    const lines = csv.replace("﻿", "").split("\r\n");
    expect(lines).toEqual(["დასახელება,ერთეული,რაოდენობა", "1. 170×76 სმ.,,", "2.,,", ",,", "1. შუშა 70სმ. SPPK70,,", ",,", "Bodenpaneel Liverpool,,7.966"]);
  });
});
