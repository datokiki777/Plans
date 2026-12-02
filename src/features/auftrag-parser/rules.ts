import type { ParserRule } from "@/entities/parser-rule";
import type { AggregatedRow, AggregatedSource, AuftragRow } from "./types";

/** A row's matchable text - what every rule's `pattern` is tested against
 * (case-insensitive "contains"). Always "<id> <name>" so a rule can target
 * either field, or both together (e.g. an ID that's only meaningful next
 * to a particular name). */
function matchText(id: string, name: string): string {
  return `${id} ${name}`.toLowerCase();
}

/** Exported so the UI can find exactly which saved rule is hiding/renaming
 * a given group, e.g. to offer "restore" (delete the matching ignore rule)
 * without the user having to go find it in the rules list themselves. */
export function findMatchingRule(rules: ParserRule[], kind: ParserRule["kind"], id: string, name: string): ParserRule | undefined {
  const text = matchText(id, name);
  return rules.find((r) => r.kind === kind && r.pattern && text.includes(r.pattern.toLowerCase()));
}

const findRule = findMatchingRule;

export interface CleanedRow extends AuftragRow {
  hidden: boolean;
  /** True when an explicit "merge" rule matched this row - see
   * aggregateRows, which then groups it by name alone, ignoring its raw ID.
   * Without this, two rows the user has explicitly declared the same
   * position can still end up in different groups whenever one PDF left
   * the ID column blank for it and another didn't: the aggregation key
   * prefers ID over name, so merging only the (already-identical) name
   * text would otherwise do nothing. */
  merged: boolean;
}

/**
 * Applies every saved rule to a single raw row - the original parsed data
 * (AuftragRow) is never mutated, only this derived, "cleaned" copy. Order:
 * rename/unit corrections first (so a later merge rule can match the
 * corrected text), then merge (canonical name), then ignore (hidden flag) -
 * matches the order a user would expect ("fix the name, THEN decide it
 * should also be merged/hidden").
 */
export function applyRules(row: AuftragRow, rules: ParserRule[]): CleanedRow {
  let { id, name, unit } = row;

  const renameRule = findRule(rules, "rename", id, name);
  if (renameRule?.replacement) name = renameRule.replacement;

  const unitRule = findRule(rules, "unit", id, name);
  if (unitRule?.replacement) unit = unitRule.replacement;

  const mergeRule = findRule(rules, "merge", id, name);
  const merged = Boolean(mergeRule?.replacement);
  if (mergeRule?.replacement) name = mergeRule.replacement;

  const hidden = Boolean(findRule(rules, "ignore", id, name));

  return { ...row, id, name, unit, hidden, merged };
}

/** Sums floats without the usual binary-float drift (0.1 + 0.2 !== 0.3) by
 * working in thousandths as integers, then dividing back down - rounds to
 * 3 decimal places, matching the PDFs' own precision (e.g. 1.204). */
function sumQty(values: number[]): number {
  const totalThousandths = values.reduce((sum, v) => sum + Math.round(v * 1000), 0);
  return totalThousandths / 1000;
}

/**
 * Groups cleaned rows from one or more parsed PDFs into one merged result,
 * keyed by (canonical id, falling back to name, when id is blank) + unit -
 * see the architecture brief §4. Every group keeps which file(s) it came
 * from and how much each contributed, for the per-row "breakdown" UI.
 */
export function aggregateRows(rowsByFile: Array<{ fileName: string; rows: CleanedRow[] }>): AggregatedRow[] {
  const groups = new Map<string, AggregatedRow>();

  for (const { fileName, rows } of rowsByFile) {
    for (const row of rows) {
      // A merged row is keyed by name alone, never its raw ID - see the
      // CleanedRow.merged doc comment above.
      const idKey = row.merged ? "" : row.id.trim().toLowerCase();
      const nameKey = row.name.trim().toLowerCase();
      const unitKey = row.unit.trim().toLowerCase();
      const key = `${idKey || nameKey}::${unitKey}`;

      let group = groups.get(key);
      if (!group) {
        group = {
          key,
          id: row.id,
          name: row.name,
          unit: row.unit,
          qty: 0,
          hidden: row.hidden,
          sources: []
        };
        groups.set(key, group);
      }

      const existingSource = group.sources.find((s) => s.fileName === fileName);
      if (existingSource) {
        existingSource.qty = sumQty([existingSource.qty, row.qty]);
      } else {
        group.sources.push({ fileName, qty: row.qty } satisfies AggregatedSource);
      }
      group.hidden = group.hidden || row.hidden;
    }
  }

  for (const group of groups.values()) {
    group.qty = sumQty(group.sources.map((s) => s.qty));
  }

  return [...groups.values()].sort((a, b) => a.name.localeCompare(b.name, "ka"));
}
