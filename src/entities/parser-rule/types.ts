/**
 * A user-taught "learning" rule for the Auftrag-PDF material parser (see
 * features/auftrag-parser). These let the user train the app on what it
 * does NOT need (ignore), what two differently-worded positions actually
 * mean the same thing (merge), and how to correct a mis-worded name/unit
 * (rename/unit) - without ever touching the parser's own code or the
 * original parsed data (rules are applied as a pass AFTER parsing - see
 * features/auftrag-parser/rules.ts).
 *
 * A fifth kind, "category", lets the user teach the app which of the
 * "Duschtasse/Glas/Tür" item types a position belongs to, for the
 * "დატვირთვის ტექსტი" (loading text) tab - see
 * features/auftrag-parser/categorize.ts. Most positions are recognized
 * automatically from their name there; this rule is only needed when a
 * future PDF phrases one differently than anything seen so far.
 *
 * One shape for all five kinds rather than five separate tables/fields:
 * `pattern` is always matched case-insensitively as a substring against a
 * row's "id name" text; `replacement` is unused (null) for "ignore" and
 * holds the canonical value to use instead for the other four kinds (for
 * "category", one of the AuftragCategory values from categorize.ts).
 */
export type ParserRuleKind = "ignore" | "merge" | "rename" | "unit" | "category";

export interface ParserRule {
  id: string;
  kind: ParserRuleKind;
  /** Matched case-insensitively as a substring against "<id> <name>". */
  pattern: string;
  /** Canonical replacement name (merge/rename) or unit (unit). Always null for "ignore". */
  replacement: string | null;
  createdAt: string;
  updatedAt: string;
}

export type NewParserRuleInput = Pick<ParserRule, "kind" | "pattern"> & Partial<Pick<ParserRule, "replacement">>;

export const PARSER_RULE_KIND_LABELS: Record<ParserRuleKind, string> = {
  ignore: "დამალვა",
  merge: "გაერთიანება",
  rename: "დასახელების გასწორება",
  unit: "ერთეულის გასწორება",
  category: "კატეგორია"
};
