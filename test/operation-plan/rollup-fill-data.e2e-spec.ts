import { INestApplication } from '@nestjs/common';
import { createTestApp, cleanTestDatabase } from '../app-test.factory';
import { ExTopInfoRepository } from '../../src/modules/operation-plan/repositories/ex-top-info.repository';
import { ExItemsDataRepository } from '../../src/modules/operation-plan/repositories/ex-items-data.repository';
import { ExGeneralMetricsRepository } from '../../src/modules/operation-plan/repositories/ex-general-metrics.repository';
import { HdExternalActivitiesRepository } from '../../src/modules/operation-plan/repositories/hd-external-activities.repository';
import { HdItemsDataRepository } from '../../src/modules/operation-plan/repositories/hd-items-data.repository';
import { HdOtherActivitiesRepository } from '../../src/modules/operation-plan/repositories/hd-other-activities.repository';
import { HdTableInfoRepository } from '../../src/modules/operation-plan/repositories/hd-table-info.repository';
import { HdTopInfoRepository } from '../../src/modules/operation-plan/repositories/hd-top-info.repository';
import { HdTotalActivitiesRepository } from '../../src/modules/operation-plan/repositories/hd-total-activities.repository';
import { MdExternalActivitiesRepository } from '../../src/modules/operation-plan/repositories/md-external-activities.repository';
import { MdItemsDataRepository } from '../../src/modules/operation-plan/repositories/md-items-data.repository';
import { MdOtherActivitiesRepository } from '../../src/modules/operation-plan/repositories/md-other-activities.repository';
import { MdTableInfoRepository } from '../../src/modules/operation-plan/repositories/md-table-info.repository';
import { MdTopInfoRepository } from '../../src/modules/operation-plan/repositories/md-top-info.repository';
import { MdTotalActivitiesRepository } from '../../src/modules/operation-plan/repositories/md-total-activities.repository';
import { StuExternalActivitiesRepository } from '../../src/modules/operation-plan/repositories/stu-external-activities.repository';
import { StuInternalActivitiesRepository } from '../../src/modules/operation-plan/repositories/stu-internal-activities.repository';
import { StuTableInfoRepository } from '../../src/modules/operation-plan/repositories/stu-table-info.repository';
import { StuUserActivitiesRepository } from '../../src/modules/operation-plan/repositories/stu-user-activities.repository';

/**
 * AOP-6963 — regression guard for the BI rollup dual-write.
 *
 * Every rollup's `fillData()` was extended to propagate `tier_id` alongside the
 * four tier booleans. For the aggregating queries that meant extending a
 * positional `GROUP BY` — a fragile edit that only fails at query-plan time, not
 * compile time. This runs each `fillData()` against the migrated test DB (empty
 * source tables): Postgres validates the group-by + the `tier_id` column
 * reference on plan, so a future edit that drops `tier_id` or breaks a group-by
 * fails here rather than silently blanking the Dashboard in prod.
 */
describe('BI rollup fillData — tier_id dual-write (e2e)', () => {
  let app: INestApplication;

  const REPOSITORIES = [
    ExTopInfoRepository,
    ExItemsDataRepository,
    ExGeneralMetricsRepository,
    HdExternalActivitiesRepository,
    HdItemsDataRepository,
    HdOtherActivitiesRepository,
    HdTableInfoRepository,
    HdTopInfoRepository,
    HdTotalActivitiesRepository,
    MdExternalActivitiesRepository,
    MdItemsDataRepository,
    MdOtherActivitiesRepository,
    MdTableInfoRepository,
    MdTopInfoRepository,
    MdTotalActivitiesRepository,
    StuExternalActivitiesRepository,
    StuInternalActivitiesRepository,
    StuTableInfoRepository,
    StuUserActivitiesRepository,
  ];

  beforeAll(async () => {
    app = await createTestApp();
    await app.init();
  });

  afterAll(async () => {
    await cleanTestDatabase(app);
    await app.close();
  });

  it.each(REPOSITORIES.map((R) => [R.name, R] as const))(
    '%s.fillData() executes (tier_id column + group-by valid)',
    async (_name, Repository) => {
      const repository = app.get(Repository);
      await expect(repository.fillData()).resolves.toBeDefined();
    },
  );
});
