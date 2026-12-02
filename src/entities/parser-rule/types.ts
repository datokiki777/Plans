/**
 * A user-taught "learning" rule for the Auftrag-PDF material parser (see
 * features/auftrag-parser). These let the user train the app on what it
 * does NOT need (ignore), what two differently-worded positions actually
 * mean the same thing (merge), and how to correct a mis-worded name/unit
 * (rename/unit) - without ever touching the parser's own code or the
 * original parsed data (rules are applied as a pass AFTER parsing - see
 * features/auftrag-parser/rules.ts).
 *
 * One shape for all four kinds rather than four separate tables/fields:
 * `pattern` is always matched case-insensitively as a substring against a
 * row's "id name" text; `replacement` is unused (null) for "ignore" and
 * holds the canonical value to use instead for the other three kinds.
 */
export type ParserRuleKind = "ignore" | "merge" | "rename" | "unit";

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
  unit: "ერთეულის გასწორება"
};
