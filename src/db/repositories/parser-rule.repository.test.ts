import { describe, expect, it, beforeEach, afterEach } from "vitest";
import { AppDatabase } from "@/db/database";
import { LocalParserRuleRepository } from "./parser-rule.repository";

describe("LocalParserRuleRepository", () => {
  let testDb: AppDatabase;
  let repo: LocalParserRuleRepository;

  beforeEach(() => {
    testDb = new AppDatabase(`test-${crypto.randomUUID()}`);
    repo = new LocalParserRuleRepository(testDb);
  });

  afterEach(async () => {
    testDb.close();
    await testDb.delete();
  });

  it("create() defaults replacement to null (an ignore rule has none)", async () => {
    const rule = await repo.create({ kind: "ignore", pattern: "rabatt" });
    expect(rule.replacement).toBeNull();
    expect(rule.kind).toBe("ignore");
    expect(rule.pattern).toBe("rabatt");
  });

  it("create() accepts an explicit replacement (merge/rename/unit)", async () => {
    const rule = await repo.create({ kind: "merge", pattern: "wpa93", replacement: "Wandpaneel Ampara" });
    expect(rule.replacement).toBe("Wandpaneel Ampara");
  });

  it("list() returns every saved rule, newest first", async () => {
    const older = await repo.create({ kind: "ignore", pattern: "pauschale" });
    await new Promise((r) => setTimeout(r, 2));
    const newer = await repo.create({ kind: "ignore", pattern: "zuschlag" });

    const list = await repo.list();
    expect(list.map((r) => r.id)).toEqual([newer.id, older.id]);
  });

  it("delete() removes the rule", async () => {
    const rule = await repo.create({ kind: "unit", pattern: "quadratmeter", replacement: "Quadratmeter" });
    await repo.delete(rule.id);
    expect(await repo.list()).toHaveLength(0);
  });
});
