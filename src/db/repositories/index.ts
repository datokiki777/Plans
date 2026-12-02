import { db } from "@/db/database";
import { LocalClientRepository } from "./client.repository";
import { LocalJobRepository } from "./job.repository";
import { LocalGroupRepository } from "./group.repository";
import { LocalGroupPeriodRepository } from "./group-period.repository";
import { LocalTemplateRepository } from "./template.repository";
import { LocalLoadingRepository } from "./loading.repository";
import { LocalWorkerRepository } from "./worker.repository";
import { LocalStayRepository } from "./stay.repository";
import { LocalCorrectionRepository } from "./correction.repository";
import { LocalCorrectionFileRepository } from "./correction-file.repository";
import { LocalMigrationRepository } from "./migration.repository";
import { LocalParserRuleRepository } from "./parser-rule.repository";

/**
 * Single place the app wires repository interfaces to their concrete
 * implementation. Features/components import from here (e.g.
 * `import { clientRepository } from "@/db/repositories"`), never from a
 * specific `Local*Repository` class - this is what lets a future
 * `RemoteJobRepository`/`SyncingJobRepository` swap in later by editing only
 * this file. See ARCHITECTURE.md §3.
 */
export const clientRepository = new LocalClientRepository(db);
export const jobRepository = new LocalJobRepository(db);
export const groupRepository = new LocalGroupRepository(db);
export const groupPeriodRepository = new LocalGroupPeriodRepository(db);
export const templateRepository = new LocalTemplateRepository(db);
export const loadingRepository = new LocalLoadingRepository(db);
export const workerRepository = new LocalWorkerRepository(db);
export const stayRepository = new LocalStayRepository(db);
export const correctionRepository = new LocalCorrectionRepository(db);
export const correctionFileRepository = new LocalCorrectionFileRepository(db);
export const migrationRepository = new LocalMigrationRepository(db);
export const parserRuleRepository = new LocalParserRuleRepository(db);

export type { ClientRepository } from "./client.repository";
export type { JobRepository } from "./job.repository";
export type { GroupRepository } from "./group.repository";
export type { GroupPeriodRepository, GroupPeriodUpdate } from "./group-period.repository";
export type { TemplateRepository } from "./template.repository";
export type { LoadingRepository } from "./loading.repository";
export type { WorkerRepository } from "./worker.repository";
export type { StayRepository } from "./stay.repository";
export type { CorrectionRepository, CorrectionUpdate } from "./correction.repository";
export type { CorrectionFileRepository } from "./correction-file.repository";
export type { MigrationRepository } from "./migration.repository";
export type { ParserRuleRepository } from "./parser-rule.repository";
