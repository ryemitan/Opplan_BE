import { INestApplication } from '@nestjs/common';
import * as request from 'supertest';
import {
  activeTestUser,
  cleanTestDatabase,
  createAuthenticatedTestApp,
} from '../app-test.factory';
import {
  PLATFORM_ADMIN_USER,
  MANAGING_DIRECTOR_USER,
  HEAD_OF_DEPARTMENT_USER,
  STANDARD_USER_FIXTURE,
} from '../fixtures/user.fixtures';
import { seedTestUsers } from '../fixtures/db-seed';
import { EOrganizationalLevel } from '@common/enums/organizational-level.enum';

/**
 * E2E for the Tier read surface (AOP-1234, Phase 2):
 *  - GET /v1/tier — Active/Retired tabs, tab counts, name + org-level search.
 *  - GET /v1/tier/:id — single tier, 404 on unknown id.
 *
 * The 4 legacy tiers (Tier 1/2/2.5/3) + their org-level mapping are reference
 * data seeded by migration and preserved across test cleans, so the list is
 * asserted against them directly.
 *
 * Permission model: VIEW_TIER (Platform Admin only) — all other roles 403.
 */
describe('Tier read surface (e2e)', () => {
  let app: INestApplication;
  let httpServer: any;

  beforeAll(async () => {
    app = await createAuthenticatedTestApp();
    await app.init();
    httpServer = app.getHttpServer();
  });

  afterAll(async () => {
    await cleanTestDatabase(app);
    await app.close();
  });

  beforeEach(async () => {
    activeTestUser.value = PLATFORM_ADMIN_USER;
    await seedTestUsers(app);
  });

  afterEach(async () => {
    await cleanTestDatabase(app);
  });

  const byName = (rows: any[], name: string) =>
    rows.find((r) => r.name === name);

  it('lists seeded tiers with org-levels and tab counts', async () => {
    const res = await request(httpServer).get('/v1/tier');
    expect(res.status).toBe(200);

    expect(res.body.count).toBe(4);
    expect(res.body.activeCount).toBe(4);
    expect(res.body.retiredCount).toBe(0);
    expect(res.body.rows).toHaveLength(4);

    expect(byName(res.body.rows, 'Tier 1').organizationalLevels).toEqual([
      EOrganizationalLevel.CLUSTER,
    ]);
    expect(byName(res.body.rows, 'Tier 2').organizationalLevels.sort()).toEqual(
      [
        EOrganizationalLevel.DIVISION,
        EOrganizationalLevel.STANDALONE_DEPARTMENT,
      ].sort(),
    );
    expect(byName(res.body.rows, 'Tier 2.5').organizationalLevels).toEqual([
      EOrganizationalLevel.REPORTING_DEPARTMENT,
    ]);
    expect(byName(res.body.rows, 'Tier 3').organizationalLevels).toEqual([
      EOrganizationalLevel.UNIT,
    ]);

    // Every row carries the server-computed capability flags as booleans. The
    // flag *values* depend on objective/OP linkage that other e2e specs mutate
    // (the shared serial DB has no per-file isolation), so the value logic is
    // asserted in the unit specs, not here — this only proves the enrichment ran.
    for (const row of res.body.rows) {
      expect(typeof row.canEdit).toBe('boolean');
      expect(typeof row.canDelete).toBe('boolean');
      expect(typeof row.canRetire).toBe('boolean');
    }
  });

  it('filters tiers by name and org-level', async () => {
    // Name substring: "Tier 2" matches Tier 2 and Tier 2.5.
    const byNameRes = await request(httpServer).get('/v1/tier').query({
      search: 'Tier 2',
    });
    expect(byNameRes.status).toBe(200);
    expect(byNameRes.body.rows.map((r: any) => r.name).sort()).toEqual([
      'Tier 2',
      'Tier 2.5',
    ]);
    expect(byNameRes.body.count).toBe(2);

    // Org-level label: "unit" matches only Tier 3.
    const byOrgLevelRes = await request(httpServer).get('/v1/tier').query({
      search: 'unit',
    });
    expect(byOrgLevelRes.status).toBe(200);
    expect(byOrgLevelRes.body.rows.map((r: any) => r.name)).toEqual(['Tier 3']);
  });

  it('returns a single tier and 404 for an unknown id', async () => {
    const ok = await request(httpServer).get('/v1/tier/1');
    expect(ok.status).toBe(200);
    expect(ok.body).toMatchObject({
      id: 1,
      name: 'Tier 1',
      organizationalLevels: [EOrganizationalLevel.CLUSTER],
    });

    const notFound = await request(httpServer).get('/v1/tier/99999');
    expect(notFound.status).toBe(404);
    expect(notFound.body.error_code).toBe(273);
  });

  it('restricts tier read to Platform Admin', async () => {
    // Platform Admin — allowed.
    activeTestUser.value = PLATFORM_ADMIN_USER;
    await request(httpServer).get('/v1/tier').expect(200);
    await request(httpServer).get('/v1/tier/1').expect(200);

    // Every other role — forbidden.
    for (const user of [
      MANAGING_DIRECTOR_USER,
      HEAD_OF_DEPARTMENT_USER,
      STANDARD_USER_FIXTURE,
    ]) {
      activeTestUser.value = user;
      await request(httpServer).get('/v1/tier').expect(403);
      await request(httpServer).get('/v1/tier/1').expect(403);
    }
  });
});
