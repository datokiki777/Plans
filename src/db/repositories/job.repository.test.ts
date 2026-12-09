import { describe, expect, it, beforeEach, afterEach } from "vitest";
import { AppDatabase } from "@/db/database";
import { LocalJobRepository } from "@/db/repositories/job.repository";
import { LocalClientRepository } from "@/db/repositories/client.repository";
import { LocalGroupRepository } from "@/db/repositories/group.repository";
import type { Job } from "@/entities/job";

function blankJobInput(overrides: Partial<Job> & { clientId: string; clientSnapshot: Job["clientSnapshot"] }) {
  return {
    groupId: null,
    status: "planned" as const,
    seller: "",
    jobDate: null,
    jobDurationDays: null,
    packageType: "",
    antiSlip: "",
    showerTraySize: "",
    glassPartitionSize: [],
    hingedDoorSize: "",
    panelColor: "",
    floorPanelColor: "",
    panelHeight: "",
    installables: [],
    extraWork: [],
    workNotes: [],
    ...overrides
  };
}

describe("LocalJobRepository", () => {
  let testDb: AppDatabase;
  let jobs: LocalJobRepository;
  let clients: LocalClientRepository;
  let groups: LocalGroupRepository;

  beforeEach(() => {
    testDb = new AppDatabase(`test-${crypto.randomUUID()}`);
    jobs = new LocalJobRepository(testDb);
    clients = new LocalClientRepository(testDb);
    groups = new LocalGroupRepository(testDb);
  });

  afterEach(async () => {
    testDb.close();
    await testDb.delete();
  });

  it("creates a job with generated id/timestamps and status as given", async () => {
    const client = await clients.create({ fullName: "კლიენტი", address: "", phone: "", googleMapsLink: "", notes: "" });
    const job = await jobs.create(blankJobInput({ clientId: client.id, clientSnapshot: { fullName: client.fullName, address: "", phone: "" } }));
    expect(job.id).toBeTruthy();
    expect(job.status).toBe("planned");
    expect(job.archivedAt).toBeNull();
  });

  it("editing a client's info LATER does not change an existing job's clientSnapshot (historical correctness)", async () => {
    const client = await clients.create({ fullName: "საწყისი სახელი", address: "ძველი მისამართი", phone: "111", googleMapsLink: "", notes: "" });
    const job = await jobs.create(
      blankJobInput({
        clientId: client.id,
        clientSnapshot: { fullName: client.fullName, address: client.address, phone: client.phone }
      })
    );

    // The client's real info changes later...
    await clients.update(client.id, { fullName: "ახალი სახელი", address: "ახალი მისამართი", phone: "999" });

    // ...but the job's snapshot must be completely untouched.
    const reloaded = await jobs.getById(job.id);
    expect(reloaded?.clientSnapshot).toEqual({ fullName: "საწყისი სახელი", address: "ძველი მისამართი", phone: "111" });
  });

  it("setStatus/archive/restore transitions set archivedAt consistently", async () => {
    const client = await clients.create({ fullName: "კლიენტი", address: "", phone: "", googleMapsLink: "", notes: "" });
    const job = await jobs.create(blankJobInput({ clientId: client.id, clientSnapshot: { fullName: client.fullName, address: "", phone: "" } }));

    await jobs.setStatus(job.id, "active");
    expect((await jobs.getById(job.id))?.status).toBe("active");
    expect((await jobs.getById(job.id))?.archivedAt).toBeNull();

    await jobs.archive(job.id);
    const archived = await jobs.getById(job.id);
    expect(archived?.status).toBe("archived");
    expect(archived?.archivedAt).not.toBeNull();

    await jobs.restore(job.id);
    const restored = await jobs.getById(job.id);
    expect(restored?.status).toBe("active");
    expect(restored?.archivedAt).toBeNull();
  });

  it.each(["planned", "active", "completed"] as const)(
    "archive() then restore() returns a %s job to exactly %s, not a hardcoded status",
    async (originalStatus) => {
      const client = await clients.create({ fullName: "კლიენტი", address: "", phone: "", googleMapsLink: "", notes: "" });
      const job = await jobs.create(
        blankJobInput({ clientId: client.id, status: originalStatus, clientSnapshot: { fullName: client.fullName, address: "", phone: "" } })
      );

      await jobs.archive(job.id);
      const archived = await jobs.getById(job.id);
      expect(archived?.status).toBe("archived");
      expect(archived?.statusBeforeArchive).toBe(originalStatus);
      expect(archived?.archivedAt).not.toBeNull();

      await jobs.restore(job.id);
      const restored = await jobs.getById(job.id);
      expect(restored?.status).toBe(originalStatus);
      expect(restored?.statusBeforeArchive).toBeNull();
      expect(restored?.archivedAt).toBeNull();
    }
  );

  it("restoring a legacy/imported archived job with no remembered prior status falls back to active, never guesses completed", async () => {
    const client = await clients.create({ fullName: "კლიენტი", address: "", phone: "", googleMapsLink: "", notes: "" });
    const job = await jobs.create(
      blankJobInput({ clientId: client.id, status: "completed", clientSnapshot: { fullName: client.fullName, address: "", phone: "" } })
    );
    // Simulate a legacy-imported record: already archived, but with no
    // statusBeforeArchive ever recorded (exactly what a V1 import produces -
    // see MIGRATION_PLAN.md §5).
    await testDb.jobs.update(job.id, { status: "archived", statusBeforeArchive: null, archivedAt: new Date().toISOString() });

    await jobs.restore(job.id);
    const restored = await jobs.getById(job.id);
    expect(restored?.status).toBe("active");
    expect(restored?.status).not.toBe("completed");
    expect(restored?.statusBeforeArchive).toBeNull();
  });

  it("archiving an already-archived job does not overwrite the remembered statusBeforeArchive", async () => {
    const client = await clients.create({ fullName: "კლიენტი", address: "", phone: "", googleMapsLink: "", notes: "" });
    const job = await jobs.create(
      blankJobInput({ clientId: client.id, status: "planned", clientSnapshot: { fullName: client.fullName, address: "", phone: "" } })
    );
    await jobs.archive(job.id);
    expect((await jobs.getById(job.id))?.statusBeforeArchive).toBe("planned");

    // Calling archive() again (e.g. a redundant call) must not clobber the
    // remembered "planned" with "archived".
    await jobs.archive(job.id);
    expect((await jobs.getById(job.id))?.statusBeforeArchive).toBe("planned");
  });

  it("list() with NO filters (default/unfiltered view) returns all jobs, newest first - regression test for an unindexed orderBy that used to throw", async () => {
    const client = await clients.create({ fullName: "კლიენტი", address: "", phone: "", googleMapsLink: "", notes: "" });
    const j1 = await jobs.create(blankJobInput({ clientId: client.id, clientSnapshot: { fullName: "x", address: "", phone: "" } }));
    await new Promise((r) => setTimeout(r, 5));
    const j2 = await jobs.create(blankJobInput({ clientId: client.id, clientSnapshot: { fullName: "x", address: "", phone: "" } }));

    const result = await jobs.list();
    expect(result.map((j) => j.id)).toEqual([j2.id, j1.id]);
  });

  it("list() applies limit/offset AFTER the newest-first sort (not in random primary-key order)", async () => {
    const client = await clients.create({ fullName: "კლიენტი", address: "", phone: "", googleMapsLink: "", notes: "" });
    const created: string[] = [];
    for (let i = 0; i < 12; i++) {
      const j = await jobs.create(blankJobInput({ clientId: client.id, clientSnapshot: { fullName: `x${i}`, address: "", phone: "" } }));
      created.push(j.id);
      await new Promise((r) => setTimeout(r, 3));
    }
    const newestFirst = [...created].reverse();

    expect((await jobs.list({ limit: 5 })).map((j) => j.id)).toEqual(newestFirst.slice(0, 5));
    expect((await jobs.list({ limit: 3, offset: 4 })).map((j) => j.id)).toEqual(newestFirst.slice(4, 7));
    expect((await jobs.list({ offset: 10 })).map((j) => j.id)).toEqual(newestFirst.slice(10));
  });

  it("list() filters by status and by group using indexed queries", async () => {
    const client = await clients.create({ fullName: "კლიენტი", address: "", phone: "", googleMapsLink: "", notes: "" });
    const groupA = await groups.create({ name: "A" });
    const groupB = await groups.create({ name: "B" });

    const j1 = await jobs.create(blankJobInput({ clientId: client.id, groupId: groupA.id, status: "active", clientSnapshot: { fullName: "x", address: "", phone: "" } }));
    await jobs.create(blankJobInput({ clientId: client.id, groupId: groupB.id, status: "active", clientSnapshot: { fullName: "x", address: "", phone: "" } }));
    await jobs.create(blankJobInput({ clientId: client.id, groupId: groupA.id, status: "planned", clientSnapshot: { fullName: "x", address: "", phone: "" } }));

    expect(await jobs.list({ groupId: groupA.id, status: "active" })).toEqual([expect.objectContaining({ id: j1.id })]);
    expect((await jobs.list({ status: "active" })).length).toBe(2);
    expect((await jobs.list({ groupId: groupA.id })).length).toBe(2);
  });

  it("search() matches jobs by client name or address, INCLUDING archived ones - per explicit request", async () => {
    const client = await clients.create({ fullName: "კლიენტი", address: "", phone: "", googleMapsLink: "", notes: "" });
    const activeMatch = await jobs.create(
      blankJobInput({ clientId: client.id, status: "active", clientSnapshot: { fullName: "Giorgi Maisuradze", address: "Tbilisi", phone: "" } })
    );
    const archivedMatch = await jobs.create(
      blankJobInput({ clientId: client.id, status: "archived", clientSnapshot: { fullName: "Giorgi Archived", address: "", phone: "" } })
    );

    const results = await jobs.search("giorgi");
    expect(results.map((j) => j.id)).toContain(activeMatch.id);
    expect(results.map((j) => j.id)).toContain(archivedMatch.id);
  });

  it("search() also matches by job date, in both raw (YYYY-MM-DD) and displayed (DD.MM.YYYY) form", async () => {
    const client = await clients.create({ fullName: "კლიენტი", address: "", phone: "", googleMapsLink: "", notes: "" });
    const dated = await jobs.create(
      blankJobInput({
        clientId: client.id,
        status: "active",
        jobDate: "2026-08-15",
        clientSnapshot: { fullName: "Unrelated Name", address: "", phone: "" }
      })
    );
    const other = await jobs.create(
      blankJobInput({ clientId: client.id, status: "active", jobDate: "2026-01-01", clientSnapshot: { fullName: "Other", address: "", phone: "" } })
    );

    const byRaw = await jobs.search("2026-08-15");
    expect(byRaw.map((j) => j.id)).toEqual([dated.id]);

    const byDisplayed = await jobs.search("15.08.2026");
    expect(byDisplayed.map((j) => j.id)).toEqual([dated.id]);

    const byPartialDisplayed = await jobs.search("08.2026");
    expect(byPartialDisplayed.map((j) => j.id)).toContain(dated.id);
    expect(byPartialDisplayed.map((j) => j.id)).not.toContain(other.id);
  });

  it("listByClient returns all jobs for a client regardless of status", async () => {
    const client = await clients.create({ fullName: "კლიენტი", address: "", phone: "", googleMapsLink: "", notes: "" });
    await jobs.create(blankJobInput({ clientId: client.id, status: "active", clientSnapshot: { fullName: "x", address: "", phone: "" } }));
    await jobs.create(blankJobInput({ clientId: client.id, status: "archived", clientSnapshot: { fullName: "x", address: "", phone: "" } }));
    expect((await jobs.listByClient(client.id)).length).toBe(2);
  });

  it("delete() permanently removes a job - it no longer appears in list() or getById()", async () => {
    const client = await clients.create({ fullName: "კლიენტი", address: "", phone: "", googleMapsLink: "", notes: "" });
    const job = await jobs.create(
      blankJobInput({ clientId: client.id, status: "active", clientSnapshot: { fullName: "x", address: "", phone: "" } })
    );

    await jobs.delete(job.id);

    expect(await jobs.getById(job.id)).toBeUndefined();
    expect((await jobs.list()).map((j) => j.id)).not.toContain(job.id);
  });

  it("delete() cascades to the job's corrections AND their files - the exact reported requirement", async () => {
    const client = await clients.create({ fullName: "კლიენტი", address: "", phone: "", googleMapsLink: "", notes: "" });
    const job = await jobs.create(
      blankJobInput({ clientId: client.id, status: "active", clientSnapshot: { fullName: "x", address: "", phone: "" } })
    );
    const correctionId = "correction-1";
    await testDb.corrections.add({
      id: correctionId,
      jobId: job.id,
      status: "pending",
      comment: "კუთხე არ ზის",
      resolvedDate: null,
      createdAt: "2026-01-01T00:00:00.000Z",
      updatedAt: "2026-01-01T00:00:00.000Z"
    });
    await testDb.correctionFiles.add({
      id: "file-1",
      correctionId,
      fileType: "image",
      fileName: "photo.jpg",
      blob: new Blob(["x"]),
      createdAt: "2026-01-01T00:00:00.000Z"
    });

    await jobs.delete(job.id);

    expect(await testDb.corrections.where("jobId").equals(job.id).count()).toBe(0);
    expect(await testDb.correctionFiles.where("correctionId").equals(correctionId).count()).toBe(0);
  });

  it("archive() (not delete) leaves the job's corrections completely untouched - archiving is always safe", async () => {
    const client = await clients.create({ fullName: "კლიენტი", address: "", phone: "", googleMapsLink: "", notes: "" });
    const job = await jobs.create(
      blankJobInput({ clientId: client.id, status: "active", clientSnapshot: { fullName: "x", address: "", phone: "" } })
    );
    await testDb.corrections.add({
      id: "correction-1",
      jobId: job.id,
      status: "pending",
      comment: "კუთხე არ ზის",
      resolvedDate: null,
      createdAt: "2026-01-01T00:00:00.000Z",
      updatedAt: "2026-01-01T00:00:00.000Z"
    });

    await jobs.archive(job.id);

    expect(await testDb.corrections.where("jobId").equals(job.id).count()).toBe(1);
  });
});
