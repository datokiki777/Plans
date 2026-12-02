import { Card } from "@/shared/ui/Card";
import { Button } from "@/shared/ui/Button";
import { EmptyState } from "@/shared/ui/EmptyState";
import type { ParserRule } from "@/entities/parser-rule";
import { PARSER_RULE_KIND_LABELS } from "@/entities/parser-rule";
import { CATEGORY_LABELS, type AuftragCategory } from "./categorize";
import "./RulesList.css";

/** "category" rules store an English key (duschtasse/glas/kari) as their
 * replacement - shown to the user in Georgian, like everywhere else. */
function displayReplacement(rule: ParserRule): string | null {
  if (!rule.replacement) return null;
  if (rule.kind === "category") return CATEGORY_LABELS[rule.replacement as AuftragCategory] ?? rule.replacement;
  return rule.replacement;
}

export interface RulesListProps {
  rules: ParserRule[];
  onDelete: (id: string) => void;
}

/** The "წესების მართვა" screen - every rule the user has taught the parser
 * so far, with a way to undo one. Rules apply the moment they're saved
 * (RulesList itself does nothing active - see AuftragParserPage, which
 * re-runs applyRules/aggregateRows whenever the rule list changes). */
export function RulesList({ rules, onDelete }: RulesListProps) {
  if (rules.length === 0) {
    return <EmptyState title="წესები ჯერ არ არის" description="სია ან ცალკეული პოზიცია რომ დამალო/გააერთიანო/გაასწორო, გამოიყენე შედეგის ცხრილის ღილაკები." />;
  }

  return (
    <div className="auftrag-rules-list">
      {rules.map((rule) => (
        <Card key={rule.id} className="auftrag-rules-list__row">
          <div className="auftrag-rules-list__info">
            <span className="auftrag-rules-list__kind">{PARSER_RULE_KIND_LABELS[rule.kind]}</span>
            <span className="auftrag-rules-list__pattern">„{rule.pattern}“</span>
            {displayReplacement(rule) && <span className="auftrag-rules-list__arrow">→ {displayReplacement(rule)}</span>}
          </div>
          <Button variant="danger" onClick={() => onDelete(rule.id)}>
            წაშლა
          </Button>
        </Card>
      ))}
    </div>
  );
}
