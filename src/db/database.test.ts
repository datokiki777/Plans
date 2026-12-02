import { describe, expect, it, afterEach } from "vitest";
import Dexie from "dexie";
import { AppDatabase, V2_DB_NAME } from "@/db/database";

describe("AppDatabase", () => {
  const openDatabases: AppDatabase[] = [];

  afterEach(async () => {
    while (openDatabases.length) {
      const instance = openDatabases.pop();
      instance?.close();
      if (instance) await instance.delete();
    }
  });

  it("uses the exact V2 database name, distinct from V1's", () => {
    expect(V2_DB_NAME).toBe("shower-plan-assistant-v2");
    expect(V2_DB_NAME).not.toBe("shower-plan-assistant");
  });

  it("opens successfully at the current schema version with all ten tables", async () => {
    const testDb = new AppDatabase(`test-${crypto.randomUUID()}`);
    openDatabases.push(testDb);

    await testDb.open();

    expect(testDb.verno).toBe(10);
    expect(testDb.tables.map((t) => t.name).sort()).toEqual(
      [
        "clients",
        "correctionFiles",
        "corrections",
        "fieldTemplates",
        "groupPeriods",
        "groups",
        "jobs",
        "loadingItems",
        "loadingLists",
        "migrationRecords",
        "parserRules",
        "stays",
        "workers"
      ].sort()
    );
  });

  it("migrates an existing version-1 database: backfills statusBeforeArchive on real upgrade, not just on fresh installs", async () => {
    const dbName = `test-migration-${crypto.randomUUID()}`;

    // Simulate a real V2 user who has been running schema version 1 (i.e.
    // before this correction shipped) and already has a job saved without
    // statusBeforeArchive at all.
    const legacyDb = new Dexie(dbName);
    legacyDb.version(1).stores({
      clients: "id, fullName, archivedAt",
      jobs: "id, clientId, groupId, status, jobDate, [groupId+status]",
      groups: "id, name, archivedAt",
      fieldTemplates: "id, fieldKey, [fieldKey+sortOrder]",
      loadingLists: "id, archivedAt",
      loadingItems: "id, loadingListId, [loadingListId+category]",
      workers: "id, archivedAt",
      stays: "id, workerId, [workerId+entryDate]",
      migrationRecords: "id, sourceExportId"
    });
    await legacyDb.open();
    await legacyDb.table("jobs").add({
      id: "legacy-job-1",
      clientId: "c1",
      groupId: null,
      status: "archived",
      // no statusBeforeArchive field at all - this is the real pre-migration shape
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
      clientSnapshot: { fullName: "Legacy Client", address: "", phone: "" },
      createdAt: "2026-01-01T00:00:00.000Z",
      updatedAt: "2026-01-01T00:00:00.000Z",
      archivedAt: "2026-01-01T00:00:00.000Z"
    });
    legacyDb.close();

    // Now open the SAME database name with the real AppDatabase (schema
    // version 2) - this exercises the actual upgrade() path, not a
    // freshly-created database that never needed migrating.
    const upgraded = new AppDatabase(dbName);
    openDatabases.push(upgraded);
    await upgraded.open();

    expect(upgraded.verno).toBe(10);
    const migratedJob = await upgraded.jobs.get("legacy-job-1");
    expect(migratedJob?.statusBeforeArchive).toBeNull();
    expect(migratedJob?.status).toBe("archived"); // untouched by the migration itself
    expect(migratedJob?.seller).toBe(""); // backfilled by the version-3 upgrade in the same chain
  });

  it("migrates an existing pre-version-4 database: backfills LoadingList.specialNote on real upgrade", async () => {
    const dbName = `test-migration-loadinglist-${crypto.randomUUID()}`;

    const legacyDb = new Dexie(dbName);
    legacyDb.version(1).stores({
      clients: "id, fullName, archivedAt",
      jobs: "id, clientId, groupId, status, jobDate, [groupId+status]",
      groups: "id, name, archivedAt",
      fieldTemplates: "id, fieldKey, [fieldKey+sortOrder]",
      loadingLists: "id, archivedAt",
      loadingItems: "id, loadingListId, [loadingListId+category]",
      workers: "id, archivedAt",
      stays: "id, workerId, [workerId+entryDate]",
      migrationRecords: "id, sourceExportId"
    });
    await legacyDb.open();
    await legacyDb.table("loadingLists").add({
      id: "legacy-list-1",
      title: "Legacy List",
      // no specialNote field at all - the real pre-migration shape
      createdAt: "2026-01-01T00:00:00.000Z",
      updatedAt: "2026-01-01T00:00:00.000Z",
      archivedAt: null
    });
    legacyDb.close();

    const upgraded = new AppDatabase(dbName);
    openDatabases.push(upgraded);
    await upgraded.open();

    const migratedList = await upgraded.loadingLists.get("legacy-list-1");
    expect(migratedList?.specialNote).toBe("");
    expect(migratedList?.title).toBe("Legacy List"); // untouched by the migration itself
  });

  it("migrates an existing pre-version-5 database: backfills Group.carNumber/worker1Name/worker2Name and creates groupPeriods", async () => {
    const dbName = `test-migration-group-${crypto.randomUUID()}`;

    const legacyDb = new Dexie(dbName);
    legacyDb.version(1).stores({
      clients: "id, fullName, archivedAt",
      jobs: "id, clientId, groupId, status, jobDate, [groupId+status]",
      groups: "id, name, archivedAt",
      fieldTemplates: "id, fieldKey, [fieldKey+sortOrder]",
      loadingLists: "id, archivedAt",
      loadingItems: "id, loadingListId, [loadingListId+category]",
      workers: "id, archivedAt",
      stays: "id, workerId, [workerId+entryDate]",
      migrationRecords: "id, sourceExportId"
    });
    await legacyDb.open();
    await legacyDb.table("groups").add({
      id: "legacy-group-1",
      name: "108. (19/08-02/09) გიო ელიბო", // the real old-style name-with-dates shape
      // no carNumber/worker1Name/worker2Name at all - the real pre-migration shape
      createdAt: "2026-01-01T00:00:00.000Z",
      updatedAt: "2026-01-01T00:00:00.000Z",
      archivedAt: null
    });
    legacyDb.close();

    const upgraded = new AppDatabase(dbName);
    openDatabases.push(upgraded);
    await upgraded.open();

    const migratedGroup = await upgraded.groups.get("legacy-group-1");
    expect(migratedGroup?.carNumber).toBeNull();
    expect(migratedGroup?.worker1Name).toBe("");
    expect(migratedGroup?.worker2Name).toBe("");
    expect(migratedGroup?.name).toBe("108. (19/08-02/09) გიო ელიბო"); // untouched by the migration itself

    // The new groupPeriods table exists and is usable after the upgrade.
    await upgraded.groupPeriods.add({
      id: "period-1",
      groupId: "legacy-group-1",
      startDate: "2026-09-01",
      endDate: "2026-09-05",
      carNumber: null,
      worker1Name: "",
      worker2Name: "",
      createdAt: "2026-01-01T00:00:00.000Z",
      updatedAt: "2026-01-01T00:00:00.000Z"
    });
    expect(await upgraded.groupPeriods.where("groupId").equals("legacy-group-1").count()).toBe(1);
  });

  it("migrates an existing pre-version-6 database: backfills GroupPeriod car/worker fields and LoadingList.groupId", async () => {
    const dbName = `test-migration-v6-${crypto.randomUUID()}`;

    const legacyDb = new Dexie(dbName);
    legacyDb.version(5).stores({
      clients: "id, fullName, archivedAt",
      jobs: "id, clientId, groupId, status, jobDate, [groupId+status]",
      groups: "id, name, archivedAt",
      fieldTemplates: "id, fieldKey, [fieldKey+sortOrder]",
      loadingLists: "id, archivedAt",
      loadingItems: "id, loadingListId, [loadingListId+category]",
      workers: "id, archivedAt",
      stays: "id, workerId, [workerId+entryDate]",
      groupPeriods: "id, groupId, [groupId+startDate]",
      migrationRecords: "id, sourceExportId"
    });
    await legacyDb.open();
    await legacyDb.table("groups").add({
      id: "g1",
      name: "108",
      carNumber: null,
      worker1Name: "",
      worker2Name: "",
      createdAt: "2026-01-01T00:00:00.000Z",
      updatedAt: "2026-01-01T00:00:00.000Z",
      archivedAt: null
    });
    await legacyDb.table("groupPeriods").add({
      id: "period-legacy",
      groupId: "g1",
      startDate: "2026-09-01",
      endDate: "2026-09-05",
      // no carNumber/worker1Name/worker2Name at all - the real pre-v6 shape
      createdAt: "2026-01-01T00:00:00.000Z",
      updatedAt: "2026-01-01T00:00:00.000Z"
    });
    await legacyDb.table("loadingLists").add({
      id: "list-legacy",
      title: "Legacy List",
      specialNote: "",
      // no groupId at all - the real pre-v6 shape
      createdAt: "2026-01-01T00:00:00.000Z",
      updatedAt: "2026-01-01T00:00:00.000Z",
      archivedAt: null
    });
    legacyDb.close();

    const upgraded = new AppDatabase(dbName);
    openDatabases.push(upgraded);
    await upgraded.open();

    const migratedPeriod = await upgraded.groupPeriods.get("period-legacy");
    expect(migratedPeriod?.carNumber).toBeNull();
    expect(migratedPeriod?.worker1Name).toBe("");
    expect(migratedPeriod?.worker2Name).toBe("");
    expect(migratedPeriod?.startDate).toBe("2026-09-01"); // untouched by the migration itself

    const migratedList = await upgraded.loadingLists.get("list-legacy");
    expect(migratedList?.groupId).toBeNull();
    expect(migratedList?.title).toBe("Legacy List"); // untouched by the migration itself
  });

  it("migrates an existing pre-version-7 database: backfills LoadingList.loadingDate", async () => {
    const dbName = `test-migration-v7-${crypto.randomUUID()}`;

    const legacyDb = new Dexie(dbName);
    legacyDb.version(6).stores({
      clients: "id, fullName, archivedAt",
      jobs: "id, clientId, groupId, status, jobDate, [groupId+status]",
      groups: "id, name, archivedAt",
      fieldTemplates: "id, fieldKey, [fieldKey+sortOrder]",
      loadingLists: "id, archivedAt",
      loadingItems: "id, loadingListId, [loadingListId+category]",
      workers: "id, archivedAt",
      stays: "id, workerId, [workerId+entryDate]",
      groupPeriods: "id, groupId, [groupId+startDate]",
      migrationRecords: "id, sourceExportId"
    });
    await legacyDb.open();
    await legacyDb.table("loadingLists").add({
      id: "list-legacy-v6",
      title: "108",
      groupId: "g1",
      specialNote: "",
      // no loadingDate at all - the real pre-v7 shape
      createdAt: "2026-01-01T00:00:00.000Z",
      updatedAt: "2026-01-01T00:00:00.000Z",
      archivedAt: null
    });
    legacyDb.close();

    const upgraded = new AppDatabase(dbName);
    openDatabases.push(upgraded);
    await upgraded.open();

    const migratedList = await upgraded.loadingLists.get("list-legacy-v6");
    expect(migratedList?.loadingDate).toBeNull();
    expect(migratedList?.title).toBe("108"); // untouched by the migration itself
  });

  it("migrates an existing pre-version-8 database: backfills LoadingList.mapsLink", async () => {
    const dbName = `test-migration-v8-${crypto.randomUUID()}`;

    const legacyDb = new Dexie(dbName);
    legacyDb.version(7).stores({
      clients: "id, fullName, archivedAt",
      jobs: "id, clientId, groupId, status, jobDate, [groupId+status]",
      groups: "id, name, archivedAt",
      fieldTemplates: "id, fieldKey, [fieldKey+sortOrder]",
      loadingLists: "id, archivedAt",
      loadingItems: "id, loadingListId, [loadingListId+category]",
      workers: "id, archivedAt",
      stays: "id, workerId, [workerId+entryDate]",
      groupPeriods: "id, groupId, [groupId+startDate]",
      migrationRecords: "id, sourceExportId"
    });
    await legacyDb.open();
    await legacyDb.table("loadingLists").add({
      id: "list-legacy-v7",
      title: "108",
      groupId: "g1",
      loadingDate: "2026-09-05",
      specialNote: "",
      // no mapsLink at all - the real pre-v8 shape
      createdAt: "2026-01-01T00:00:00.000Z",
      updatedAt: "2026-01-01T00:00:00.000Z",
      archivedAt: null
    });
    legacyDb.close();

    const upgraded = new AppDatabase(dbName);
    openDatabases.push(upgraded);
    await upgraded.open();

    const migratedList = await upgraded.loadingLists.get("list-legacy-v7");
    expect(migratedList?.mapsLink).toBe("");
    expect(migratedList?.loadingDate).toBe("2026-09-05"); // untouched by the migration itself
  });

  it("migrates an existing pre-version-9 database: the new corrections/correctionFiles tables exist and are usable", async () => {
    const dbName = `test-migration-v9-${crypto.randomUUID()}`;

    const legacyDb = new Dexie(dbName);
    legacyDb.version(8).stores({
      clients: "id, fullName, archivedAt",
      jobs: "id, clientId, groupId, status, jobDate, [groupId+status]",
      groups: "id, name, archivedAt",
      fieldTemplates: "id, fieldKey, [fieldKey+sortOrder]",
      loadingLists: "id, archivedAt",
      loadingItems: "id, loadingListId, [loadingListId+category]",
      workers: "id, archivedAt",
      stays: "id, workerId, [workerId+entryDate]",
      groupPeriods: "id, groupId, [groupId+startDate]",
      migrationRecords: "id, sourceExportId"
    });
    await legacyDb.open();
    await legacyDb.table("jobs").add({
      id: "job-legacy",
      clientId: "c1",
      groupId: null,
      status: "active",
      createdAt: "2026-01-01T00:00:00.000Z",
      updatedAt: "2026-01-01T00:00:00.000Z"
    });
    legacyDb.close();

    const upgraded = new AppDatabase(dbName);
    openDatabases.push(upgraded);
    await upgraded.open();

    // The tables didn't exist before - nothing to backfill, just confirm
    // they're there and usable after the upgrade.
    await upgraded.corrections.add({
      id: "correction-1",
      jobId: "job-legacy",
      status: "pending",
      comment: "კუთხე არ ზის",
      resolvedDate: null,
      createdAt: "2026-01-01T00:00:00.000Z",
      updatedAt: "2026-01-01T00:00:00.000Z"
    });
    await upgraded.correctionFiles.add({
      id: "file-1",
      correctionId: "correction-1",
      fileType: "image",
      fileName: "photo.jpg",
      blob: new Blob(["fake-image-bytes"], { type: "image/jpeg" }),
      createdAt: "2026-01-01T00:00:00.000Z"
    });

    expect(await upgraded.corrections.where("jobId").equals("job-legacy").count()).toBe(1);
    expect(await upgraded.correctionFiles.where("correctionId").equals("correction-1").count()).toBe(1);
  });

  it("migrates an existing pre-version-10 database: the new parserRules table exists and is usable", async () => {
    const dbName = `test-migration-v10-${crypto.randomUUID()}`;

    const legacyDb = new Dexie(dbName);
    legacyDb.version(9).stores({
      clients: "id, fullName, archivedAt",
      jobs: "id, clientId, groupId, status, jobDate, [groupId+status]",
      groups: "id, name, archivedAt",
      fieldTemplates: "id, fieldKey, [fieldKey+sortOrder]",
      loadingLists: "id, archivedAt",
      loadingItems: "id, loadingListId, [loadingListId+category]",
      workers: "id, archivedAt",
      stays: "id, workerId, [workerId+entryDate]",
      groupPeriods: "id, groupId, [groupId+startDate]",
      corrections: "id, jobId, status",
      correctionFiles: "id, correctionId",
      migrationRecords: "id, sourceExportId"
    });
    await legacyDb.open();
    legacyDb.close();

    const upgraded = new AppDatabase(dbName);
    openDatabases.push(upgraded);
    await upgraded.open();

    expect(upgraded.verno).toBe(10);
    await upgraded.parserRules.add({
      id: "rule-1",
      kind: "ignore",
      pattern: "rabatt",
      replacement: null,
      createdAt: "2026-01-01T00:00:00.000Z",
      updatedAt: "2026-01-01T00:00:00.000Z"
    });
    expect(await upgraded.parserRules.where("kind").equals("ignore").count()).toBe(1);
  });

  it("can write and read a record in each table (basic round-trip)", async () => {
    const testDb = new AppDatabase(`test-${crypto.randomUUID()}`);
    openDatabases.push(testDb);
    const now = new Date().toISOString();

    const client = { id: "c1", fullName: "Test Client", address: "", phone: "", googleMapsLink: "", notes: "", createdAt: now, updatedAt: now, archivedAt: null };
    await testDb.clients.add(client);
    expect(await testDb.clients.get("c1")).toEqual(client);

    const group = { id: "g1", name: "Test Group", carNumber: null, worker1Name: "", worker2Name: "", createdAt: now, updatedAt: now, archivedAt: null };
    await testDb.groups.add(group);
    expect(await testDb.groups.get("g1")).toEqual(group);
  });

  it("supports the [groupId+status] compound index used for the active-jobs-per-group query", async () => {
    const testDb = new AppDatabase(`test-${crypto.randomUUID()}`);
    openDatabases.push(testDb);
    const now = new Date().toISOString();

    const job = {
      id: "j1",
      clientId: "c1",
      groupId: "g1",
      status: "active" as const,
      seller: "",
      statusBeforeArchive: null,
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
      clientSnapshot: { fullName: "Test Client", address: "", phone: "" },
      createdAt: now,
      updatedAt: now,
      archivedAt: null
    };
    await testDb.jobs.add(job);

    const found = await testDb.jobs.where("[groupId+status]").equals(["g1", "active"]).toArray();
    expect(found).toHaveLength(1);
    expect(found[0]?.id).toBe("j1");
  });
});
