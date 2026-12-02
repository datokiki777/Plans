import type { AppDatabase } from "@/db/database";
import type { NewParserRuleInput, ParserRule } from "@/entities/parser-rule";
import { createId, nowIso } from "@/shared/lib/id";

export interface ParserRuleRepository {
  list(): Promise<ParserRule[]>;
  create(input: NewParserRuleInput): Promise<ParserRule>;
  delete(id: string): Promise<void>;
}

export class LocalParserRuleRepository implements ParserRuleRepository {
  private readonly db: AppDatabase;

  constructor(db: AppDatabase) {
    this.db = db;
  }

  async list(): Promise<ParserRule[]> {
    const rules = await this.db.parserRules.toArray();
    return rules.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  async create(input: NewParserRuleInput): Promise<ParserRule> {
    const now = nowIso();
    const rule: ParserRule = {
      replacement: null,
      ...input,
      id: createId(),
      createdAt: now,
      updatedAt: now
    };
    await this.db.parserRules.add(rule);
    return rule;
  }

  async delete(id: string): Promise<void> {
    await this.db.parserRules.delete(id);
  }
}
