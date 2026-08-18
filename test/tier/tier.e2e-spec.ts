import { INestApplication } from '@nestjs/common';
import { Sequelize } from 'sequelize-typescript';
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
import {
  EAssessmentLevelIdObjective,
  EAssessmentLevelType,
} from '@common/enums/assessment-level.enum';
import { AssessmentLevel } from '@common/database/models/assessment-level.model';
import { AssessmentLevelRepository } from '@modules/assessment-level/assessment.level.repository';

/**
 * Remove any tier (and its junction + assessment_level children) a create test
 * added. `tier`, `tier_organizational_level`, and `assessment_level` are
 * PRESERVED reference tables (see test/database-cleaner.ts), so cleanTestDatabase
 * does NOT truncate them — the seeded rows are tier ids 1-4 / assessment_level
 * ids 1-7. Anything above those id ceilings was created by a test and must be
 * cleared so it doesn't leak into the read-surface assertions.
 */
const clearCreatedTiers = async (app: INestApplication): Promise<void> => {
  const sequelize = app.get(Sequelize);
  await sequelize.query('DELETE FROM "assessment_level" WHERE "id" > 7;');
  await sequelize.query(
    'DELETE FROM "tier_organizational_level" WHERE "tierId" > 4;',
  );
  await sequelize.query('DELETE FROM "tier" WHERE "id" > 4;');
};

/**
 * E2E for the Tier management surface (AOP-1234):
 *  - GET /v1/tier — Active/Retired tabs, tab counts, name + org-level search (Phase 2).
 *  - GET /v1/tier/:id — single tier, 404 on unknown id (Phase 2).
 *  - POST /v1/tier — create (Phase 5): org-level children, duplicate-name (274)
 *    and invalid-combination (275) rejection, Platform-Admin-only.
 *  - PATCH /v1/tier/:id — update (Phase 7): name cascade to child titles,
 *    objective-child re-derivation on org-level change, linked-tier block (276),
 *    Platform-Admin-only, 404 on unknown id.
 *  - DELETE /v1/tier/:id — delete (Phase 6): hard-deletes an unlinked tier +
 *    children (204), linked/used block (277), Platform-Admin-only, 404 on
 *    unknown id.
 *  - PATCH /v1/tier/:id/reactivate — reactivate (Phase 9): un-retires a tier and
 *    returns it to the objective dropdown, not-retired block (280),
 *    Platform-Admin-only, 404 on unknown id.
 *
 * The 4 legacy tiers (Tier 1/2/2.5/3) + their org-level mapping are reference
 * data seeded by migration and preserved across test cleans, so the list is
 * asserted against them directly; create/update tests clean up their own rows.
 *
 * Permission model: VIEW_TIER (read) + CREATE_TIER (create) + UPDATE_TIER
 * (update), Platform Admin only — all other roles 403.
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

  describe('POST /v1/tier (create)', () => {
    // Created tiers land in preserved reference tables — clear them after each
    // create test so they don't leak into the read-surface counts above.
    afterEach(async () => {
      await clearCreatedTiers(app);
    });

    const uniqueName = (prefix: string) =>
      `${prefix} ${Math.floor(Date.now() % 1000000)}-${Math.floor(
        performance.now(),
      )}`;

    it('creates a tier with its org-level children (Platform Admin)', async () => {
      activeTestUser.value = PLATFORM_ADMIN_USER;
      const name = uniqueName('Division Tier');

      const res = await request(httpServer)
        .post('/v1/tier')
        .send({
          name,
          organizationalLevels: [
            EOrganizationalLevel.DIVISION,
            EOrganizationalLevel.STANDALONE_DEPARTMENT,
          ],
        });

      expect(res.status).toBe(201);
      expect(res.body).toMatchObject({
        name,
        isRetired: false,
      });
      expect(res.body.organizationalLevels.sort()).toEqual(
        [
          EOrganizationalLevel.DIVISION,
          EOrganizationalLevel.STANDALONE_DEPARTMENT,
        ].sort(),
      );
      expect(res.body.id).toBeGreaterThan(4);

      // A non-Unit tier is immediately editable/deletable (no linkage/usage yet).
      expect(res.body).toMatchObject({ canEdit: true, canDelete: true });

      // It shows up in the read surface (5 tiers now).
      const list = await request(httpServer).get('/v1/tier');
      expect(list.body.count).toBe(5);
    });

    it('rejects a duplicate name case-insensitively → 274', async () => {
      activeTestUser.value = PLATFORM_ADMIN_USER;
      const name = uniqueName('Dup Tier');

      await request(httpServer)
        .post('/v1/tier')
        .send({ name, organizationalLevels: [EOrganizationalLevel.CLUSTER] })
        .expect(201);

      const dup = await request(httpServer)
        .post('/v1/tier')
        .send({
          name: name.toUpperCase(),
          organizationalLevels: [EOrganizationalLevel.CLUSTER],
        });

      expect(dup.status).toBe(409);
      expect(dup.body.error_code).toBe(274);
    });

    it('rejects an invalid org-level combination → 275', async () => {
      activeTestUser.value = PLATFORM_ADMIN_USER;

      const res = await request(httpServer)
        .post('/v1/tier')
        .send({
          name: uniqueName('Bad Combo'),
          organizationalLevels: [
            EOrganizationalLevel.CLUSTER,
            EOrganizationalLevel.DIVISION,
          ],
        });

      expect(res.status).toBe(400);
      expect(res.body.error_code).toBe(275);
    });

    it('restricts tier create to Platform Admin', async () => {
      const payload = {
        name: uniqueName('Forbidden Tier'),
        organizationalLevels: [EOrganizationalLevel.CLUSTER],
      };

      for (const user of [
        MANAGING_DIRECTOR_USER,
        HEAD_OF_DEPARTMENT_USER,
        STANDARD_USER_FIXTURE,
      ]) {
        activeTestUser.value = user;
        await request(httpServer).post('/v1/tier').send(payload).expect(403);
      }

      activeTestUser.value = PLATFORM_ADMIN_USER;
      await request(httpServer).post('/v1/tier').send(payload).expect(201);
    });

    it('new tier appears in the correct authoring dropdowns', async () => {
      activeTestUser.value = PLATFORM_ADMIN_USER;

      const divisionName = uniqueName('Dropdown Division Tier');
      await request(httpServer)
        .post('/v1/tier')
        .send({
          name: divisionName,
          organizationalLevels: [EOrganizationalLevel.DIVISION],
        })
        .expect(201);

      const unitName = uniqueName('Dropdown Unit Tier');
      await request(httpServer)
        .post('/v1/tier')
        .send({
          name: unitName,
          organizationalLevels: [EOrganizationalLevel.UNIT],
        })
        .expect(201);

      // Objective authoring dropdown: the non-Unit tier's objective child now
      // appears (org-level-driven, not the legacy 5/6/7 cap); the Unit tier —
      // which has no objective child — does not. (The OP-builder dropdown is
      // driven off the generic `findAllByTypeOP`, so both op children surface
      // there; it needs an OP-permissioned fixture and is not asserted here.)
      const objectiveDropdown = await request(httpServer)
        .get('/v1/assessment-level')
        .expect(200);
      const titles = objectiveDropdown.body.rows.map((r: any) => r.title);
      expect(titles).toContain(divisionName);
      expect(titles).not.toContain(unitName);
    });

    it('a new Division tier inherits Tier-2 objective permission scope', async () => {
      // Full-stack (the piece deferred from Phase 4): seed the tier via the real
      // POST /v1/tier — not a raw insert — then prove its objective child is a
      // usable Division-rung (Tier-2) objective tier end to end.
      activeTestUser.value = PLATFORM_ADMIN_USER;

      const cluster = await request(httpServer)
        .post('/v1/cluster')
        .send({ shortName: uniqueName('CL'), fullName: uniqueName('Cluster') });
      expect(cluster.status).toBe(201);

      const division = await request(httpServer)
        .post('/v1/division')
        .send({
          shortName: uniqueName('DV'),
          fullName: uniqueName('Division'),
          clusterId: cluster.body.id,
        });
      expect(division.status).toBe(201);

      // A Cluster (Tier 1) parent — a Division objective must report to one.
      const parent = await request(httpServer)
        .post('/v1/objective')
        .send({
          tierId: EAssessmentLevelIdObjective.TIER_1,
          name: uniqueName('Parent Objective'),
        });
      expect(parent.status).toBe(201);

      const tier = await request(httpServer)
        .post('/v1/tier')
        .send({
          name: uniqueName('Scope Division Tier'),
          organizationalLevels: [EOrganizationalLevel.DIVISION],
        });
      expect(tier.status).toBe(201);

      // The create response carries no child ids — resolve the tier's objective
      // child (the id objectives are authored against).
      const objectiveChild = await app
        .get(Sequelize)
        .getRepository(AssessmentLevel)
        .findOne({
          where: {
            tierId: tier.body.id,
            type: EAssessmentLevelType.OBJECTIVE,
          },
        });
      expect(objectiveChild).not.toBeNull();
      const objectiveTierId = (objectiveChild as AssessmentLevel).id;

      // Creatable on the new Division tier under the Tier-2 rule (divisionId +
      // a Cluster parent).
      const objective = await request(httpServer)
        .post('/v1/objective')
        .send({
          tierId: objectiveTierId,
          name: uniqueName('Division Tier Objective'),
          divisionId: division.body.id,
          parentIds: [parent.body.id],
        });
      expect(objective.status).toBe(201);

      // And visible via the by-tier read scoped to the new tier id.
      const byTier = await request(httpServer)
        .get(`/v1/objective/by-tier/${objectiveTierId}`)
        .expect(200);
      expect(byTier.body.count).toBe(1);
      expect(byTier.body.rows.map((o: any) => o.id)).toContain(
        objective.body.id,
      );
    });
  });

  describe('PATCH /v1/tier/:id (update)', () => {
    // Updated tiers live in the preserved reference tables — clear the rows the
    // test created (tier + junction + assessment_level children) after each run.
    afterEach(async () => {
      await clearCreatedTiers(app);
    });

    const uniqueName = (prefix: string) =>
      `${prefix} ${Math.floor(Date.now() % 1000000)}-${Math.floor(
        performance.now(),
      )}`;

    /** The tier's `assessment_level` children as `{ type, title }` rows. */
    const childRows = async (
      tierId: number,
    ): Promise<{ type: EAssessmentLevelType; title: string }[]> => {
      const children = await app
        .get(Sequelize)
        .getRepository(AssessmentLevel)
        .findAll({ where: { tierId } });
      return children.map((c) => ({ type: c.type, title: c.title }));
    };

    const createTier = async (
      organizationalLevels: EOrganizationalLevel[],
      prefix = 'Editable Tier',
    ) => {
      const res = await request(httpServer)
        .post('/v1/tier')
        .send({ name: uniqueName(prefix), organizationalLevels })
        .expect(201);
      return res.body;
    };

    it('updates an unlinked tier and cascades the new name to its children', async () => {
      activeTestUser.value = PLATFORM_ADMIN_USER;
      const tier = await createTier([EOrganizationalLevel.DIVISION]);

      const renamed = uniqueName('Renamed Tier');
      const res = await request(httpServer)
        .patch(`/v1/tier/${tier.id}`)
        .send({ name: renamed });

      expect(res.status).toBe(200);
      expect(res.body).toMatchObject({ id: tier.id, name: renamed });

      // The op AND objective child titles both follow the tier name.
      const titles = await childRows(tier.id);
      expect(titles).toEqual(
        expect.arrayContaining([
          { type: EAssessmentLevelType.OP, title: renamed },
          { type: EAssessmentLevelType.OBJECTIVE, title: renamed },
        ]),
      );
      expect(titles.every((t) => t.title === renamed)).toBe(true);
    });

    it('re-derives the objective child when org-levels change', async () => {
      activeTestUser.value = PLATFORM_ADMIN_USER;
      // A Division tier starts with both an op and an objective child.
      const tier = await createTier(
        [EOrganizationalLevel.DIVISION],
        'Morphing Tier',
      );

      // → Unit-only drops the objective child (op child stays).
      const toUnit = await request(httpServer)
        .patch(`/v1/tier/${tier.id}`)
        .send({ organizationalLevels: [EOrganizationalLevel.UNIT] });
      expect(toUnit.status).toBe(200);
      expect(toUnit.body.organizationalLevels).toEqual([
        EOrganizationalLevel.UNIT,
      ]);
      expect((await childRows(tier.id)).map((c) => c.type)).toEqual([
        EAssessmentLevelType.OP,
      ]);

      // → back to Division re-adds the objective child.
      const toDivision = await request(httpServer)
        .patch(`/v1/tier/${tier.id}`)
        .send({ organizationalLevels: [EOrganizationalLevel.DIVISION] });
      expect(toDivision.status).toBe(200);
      expect((await childRows(tier.id)).map((c) => c.type).sort()).toEqual(
        [EAssessmentLevelType.OP, EAssessmentLevelType.OBJECTIVE].sort(),
      );
    });

    it('blocks editing a tier linked to an objective → 276', async () => {
      activeTestUser.value = PLATFORM_ADMIN_USER;

      const cluster = await request(httpServer)
        .post('/v1/cluster')
        .send({ shortName: uniqueName('CL'), fullName: uniqueName('Cluster') });
      expect(cluster.status).toBe(201);

      const division = await request(httpServer)
        .post('/v1/division')
        .send({
          shortName: uniqueName('DV'),
          fullName: uniqueName('Division'),
          clusterId: cluster.body.id,
        });
      expect(division.status).toBe(201);

      const parent = await request(httpServer)
        .post('/v1/objective')
        .send({
          tierId: EAssessmentLevelIdObjective.TIER_1,
          name: uniqueName('Parent Objective'),
        });
      expect(parent.status).toBe(201);

      const tier = await createTier(
        [EOrganizationalLevel.DIVISION],
        'Linked Tier',
      );

      const objectiveChild = await app
        .get(Sequelize)
        .getRepository(AssessmentLevel)
        .findOne({
          where: { tierId: tier.id, type: EAssessmentLevelType.OBJECTIVE },
        });
      const objectiveTierId = (objectiveChild as AssessmentLevel).id;

      // Link an objective to the tier — now it must be locked for edit.
      const objective = await request(httpServer)
        .post('/v1/objective')
        .send({
          tierId: objectiveTierId,
          name: uniqueName('Linked Objective'),
          divisionId: division.body.id,
          parentIds: [parent.body.id],
        });
      expect(objective.status).toBe(201);

      const blocked = await request(httpServer)
        .patch(`/v1/tier/${tier.id}`)
        .send({ name: uniqueName('Should Fail') });
      expect(blocked.status).toBe(409);
      expect(blocked.body.error_code).toBe(276);
    });

    it('restricts tier update to Platform Admin and 404s an unknown id', async () => {
      activeTestUser.value = PLATFORM_ADMIN_USER;
      const tier = await createTier(
        [EOrganizationalLevel.CLUSTER],
        'Perm Tier',
      );

      for (const user of [
        MANAGING_DIRECTOR_USER,
        HEAD_OF_DEPARTMENT_USER,
        STANDARD_USER_FIXTURE,
      ]) {
        activeTestUser.value = user;
        await request(httpServer)
          .patch(`/v1/tier/${tier.id}`)
          .send({ name: uniqueName('Forbidden') })
          .expect(403);
      }

      activeTestUser.value = PLATFORM_ADMIN_USER;
      const notFound = await request(httpServer)
        .patch('/v1/tier/99999')
        .send({ name: uniqueName('Ghost') });
      expect(notFound.status).toBe(404);
      expect(notFound.body.error_code).toBe(273);
    });
  });

  describe('PATCH /v1/tier/:id/retire (retire)', () => {
    afterEach(async () => {
      await clearCreatedTiers(app);
    });

    const uniqueName = (prefix: string) =>
      `${prefix} ${Math.floor(Date.now() % 1000000)}-${Math.floor(
        performance.now(),
      )}`;

    const createTier = async (
      organizationalLevels: EOrganizationalLevel[],
      prefix = 'Retirable Tier',
    ) => {
      const res = await request(httpServer)
        .post('/v1/tier')
        .send({ name: uniqueName(prefix), organizationalLevels })
        .expect(201);
      return res.body;
    };

    /** Titles currently in the objective authoring dropdown. */
    const objectiveDropdownTitles = async (): Promise<string[]> => {
      const res = await request(httpServer)
        .get('/v1/assessment-level')
        .expect(200);
      return res.body.rows.map((r: any) => r.title);
    };

    it('retires an eligible tier and drops it from the objective dropdown', async () => {
      activeTestUser.value = PLATFORM_ADMIN_USER;
      const tier = await createTier([EOrganizationalLevel.DIVISION]);

      // Present while active (unlinked → eligible to retire).
      expect(await objectiveDropdownTitles()).toContain(tier.name);

      const res = await request(httpServer).patch(`/v1/tier/${tier.id}/retire`);
      expect(res.status).toBe(200);
      expect(res.body).toMatchObject({ id: tier.id, isRetired: true });

      // Retired → gone from the objective authoring dropdown (real tier-join
      // filter in findAllByType(OBJECTIVE, includeRetired=false)).
      expect(await objectiveDropdownTitles()).not.toContain(tier.name);
    });

    it('rejects retiring an already-retired tier → 279', async () => {
      activeTestUser.value = PLATFORM_ADMIN_USER;
      const tier = await createTier([EOrganizationalLevel.CLUSTER]);

      await request(httpServer).patch(`/v1/tier/${tier.id}/retire`).expect(200);

      const again = await request(httpServer).patch(
        `/v1/tier/${tier.id}/retire`,
      );
      expect(again.status).toBe(409);
      expect(again.body.error_code).toBe(279);
    });

    it('blocks retiring a tier with an active linked objective → 278', async () => {
      activeTestUser.value = PLATFORM_ADMIN_USER;

      const cluster = await request(httpServer)
        .post('/v1/cluster')
        .send({ shortName: uniqueName('CL'), fullName: uniqueName('Cluster') });
      expect(cluster.status).toBe(201);

      const division = await request(httpServer)
        .post('/v1/division')
        .send({
          shortName: uniqueName('DV'),
          fullName: uniqueName('Division'),
          clusterId: cluster.body.id,
        });
      expect(division.status).toBe(201);

      const parent = await request(httpServer)
        .post('/v1/objective')
        .send({
          tierId: EAssessmentLevelIdObjective.TIER_1,
          name: uniqueName('Parent Objective'),
        });
      expect(parent.status).toBe(201);

      const tier = await createTier(
        [EOrganizationalLevel.DIVISION],
        'Linked Tier',
      );

      const objectiveChild = await app
        .get(Sequelize)
        .getRepository(AssessmentLevel)
        .findOne({
          where: { tierId: tier.id, type: EAssessmentLevelType.OBJECTIVE },
        });
      const objectiveTierId = (objectiveChild as AssessmentLevel).id;

      const objective = await request(httpServer)
        .post('/v1/objective')
        .send({
          tierId: objectiveTierId,
          name: uniqueName('Active Objective'),
          divisionId: division.body.id,
          parentIds: [parent.body.id],
        });
      expect(objective.status).toBe(201);

      // An active linked objective blocks retire.
      const blocked = await request(httpServer).patch(
        `/v1/tier/${tier.id}/retire`,
      );
      expect(blocked.status).toBe(409);
      expect(blocked.body.error_code).toBe(278);
    });

    it('restricts tier retire to Platform Admin', async () => {
      activeTestUser.value = PLATFORM_ADMIN_USER;
      const tier = await createTier(
        [EOrganizationalLevel.CLUSTER],
        'Perm Tier',
      );

      for (const user of [
        MANAGING_DIRECTOR_USER,
        HEAD_OF_DEPARTMENT_USER,
        STANDARD_USER_FIXTURE,
      ]) {
        activeTestUser.value = user;
        await request(httpServer)
          .patch(`/v1/tier/${tier.id}/retire`)
          .expect(403);
      }
    });

    it('findAllByType includes retired op tiers only when includeRetired is set', async () => {
      // Exercises both SQL branches of the tier-join filter against a real DB —
      // the includeRetired=true branch is otherwise untested (the endpoint's
      // tier set is gated on OP scope, and the unit spec mocks the repo).
      activeTestUser.value = PLATFORM_ADMIN_USER;
      const tier = await createTier(
        [EOrganizationalLevel.DIVISION],
        'SQL Branch Tier',
      );
      const repo = app.get(AssessmentLevelRepository, { strict: false });

      // Active tier: its op child is present in both branches.
      const activeDefault = await repo.findAllByType(EAssessmentLevelType.OP);
      expect(activeDefault.rows.map((r) => r.tierId)).toContain(tier.id);

      await request(httpServer).patch(`/v1/tier/${tier.id}/retire`).expect(200);

      // Retired tier: excluded by default, included only with includeRetired=true.
      const activeOnly = await repo.findAllByType(
        EAssessmentLevelType.OP,
        false,
      );
      expect(activeOnly.rows.map((r) => r.tierId)).not.toContain(tier.id);

      const withRetired = await repo.findAllByType(
        EAssessmentLevelType.OP,
        true,
      );
      expect(withRetired.rows.map((r) => r.tierId)).toContain(tier.id);
    });

    it('findRetiredTierLevelIds flags a retired tier op-child id', async () => {
      // Backs the OP submit guard: create a tier, resolve its op child, and
      // confirm the id is flagged only once the tier is retired (real SQL).
      activeTestUser.value = PLATFORM_ADMIN_USER;
      const tier = await createTier(
        [EOrganizationalLevel.DIVISION],
        'Guarded Tier',
      );
      const repo = app.get(AssessmentLevelRepository, { strict: false });

      const opChild = await app
        .get(Sequelize)
        .getRepository(AssessmentLevel)
        .findOne({
          where: { tierId: tier.id, type: EAssessmentLevelType.OP },
        });
      const opChildId = (opChild as AssessmentLevel).id;

      // Active tier → not flagged.
      expect(await repo.findRetiredTierLevelIds([opChildId])).toEqual([]);

      await request(httpServer).patch(`/v1/tier/${tier.id}/retire`).expect(200);

      // Retired tier → its op-child id is flagged.
      expect(await repo.findRetiredTierLevelIds([opChildId])).toEqual([
        opChildId,
      ]);
    });

    it('available/assessment-level accepts the includeRetired dashboard flag', async () => {
      // Wiring smoke: the OP-builder endpoint accepts ?includeRetired without a
      // whitelist 400 and returns the paginated shape either way. (The retired-
      // vs-active semantics are unit-covered in assessment.level.service.spec —
      // the endpoint's tier set is gated on the caller's OP update scope.)
      activeTestUser.value = PLATFORM_ADMIN_USER;

      const withRetired = await request(httpServer)
        .get('/v1/operation-plan/available/assessment-level')
        .query({ includeRetired: true });
      expect(withRetired.status).toBe(200);
      expect(Array.isArray(withRetired.body.rows)).toBe(true);

      const activeOnly = await request(httpServer)
        .get('/v1/operation-plan/available/assessment-level')
        .query({ includeRetired: false });
      expect(activeOnly.status).toBe(200);
      expect(Array.isArray(activeOnly.body.rows)).toBe(true);
    });

    it('available/assessment-level ignores stray query params (AOP-6991)', async () => {
      // The route was param-less before `includeRetired`, and the FE still
      // appends React Query's `queryKey` to it. The global forbidNonWhitelisted
      // pipe turned that into a 400 that emptied the Tier dropdown.
      activeTestUser.value = PLATFORM_ADMIN_USER;

      const res = await request(httpServer)
        .get('/v1/operation-plan/available/assessment-level')
        .query({ 'queryKey[]': 'op-plan-assessment-levels' });

      expect(res.status).toBe(200);
      expect(Array.isArray(res.body.rows)).toBe(true);
    });
  });

  describe('DELETE /v1/tier/:id (delete)', () => {
    // Deleted/created tiers live in the preserved reference tables — clear any
    // rows a test added (a blocked delete leaves the legacy row in place).
    afterEach(async () => {
      await clearCreatedTiers(app);
    });

    const uniqueName = (prefix: string) =>
      `${prefix} ${Math.floor(Date.now() % 1000000)}-${Math.floor(
        performance.now(),
      )}`;

    const createTier = async (
      organizationalLevels: EOrganizationalLevel[],
      prefix = 'Deletable Tier',
    ) => {
      const res = await request(httpServer)
        .post('/v1/tier')
        .send({ name: uniqueName(prefix), organizationalLevels })
        .expect(201);
      return res.body;
    };

    it('deletes an unlinked created tier and its children', async () => {
      activeTestUser.value = PLATFORM_ADMIN_USER;
      const tier = await createTier([EOrganizationalLevel.DIVISION]);

      await request(httpServer).delete(`/v1/tier/${tier.id}`).expect(204);

      // Gone from the read surface.
      const list = await request(httpServer).get('/v1/tier');
      expect(list.body.rows.find((r: any) => r.id === tier.id)).toBeUndefined();

      // Its assessment_level children were removed too.
      const children = await app
        .get(Sequelize)
        .getRepository(AssessmentLevel)
        .findAll({ where: { tierId: tier.id } });
      expect(children).toHaveLength(0);
    });

    it('blocks deleting a seeded legacy tier', async () => {
      activeTestUser.value = PLATFORM_ADMIN_USER;

      // A tier is deletable only while unlinked. Link an objective to legacy
      // Tier 1's objective child (assessment_level id 5) so the used/linked
      // guard fires — the realistic production state for a seeded tier.
      const objective = await request(httpServer)
        .post('/v1/objective')
        .send({
          tierId: EAssessmentLevelIdObjective.TIER_1,
          name: uniqueName('Legacy-linked Objective'),
        });
      expect(objective.status).toBe(201);

      const blocked = await request(httpServer).delete('/v1/tier/1');
      expect(blocked.status).toBe(409);
      expect(blocked.body.error_code).toBe(277);
    });

    it('restricts tier delete to Platform Admin and 404s an unknown id', async () => {
      activeTestUser.value = PLATFORM_ADMIN_USER;
      const tier = await createTier([EOrganizationalLevel.CLUSTER], 'Perm Del');

      for (const user of [
        MANAGING_DIRECTOR_USER,
        HEAD_OF_DEPARTMENT_USER,
        STANDARD_USER_FIXTURE,
      ]) {
        activeTestUser.value = user;
        await request(httpServer).delete(`/v1/tier/${tier.id}`).expect(403);
      }

      activeTestUser.value = PLATFORM_ADMIN_USER;
      const notFound = await request(httpServer).delete('/v1/tier/99999');
      expect(notFound.status).toBe(404);
      expect(notFound.body.error_code).toBe(273);
    });
  });

  describe('PATCH /v1/tier/:id/reactivate (reactivate)', () => {
    afterEach(async () => {
      await clearCreatedTiers(app);
    });

    const uniqueName = (prefix: string) =>
      `${prefix} ${Math.floor(Date.now() % 1000000)}-${Math.floor(
        performance.now(),
      )}`;

    const createTier = async (
      organizationalLevels: EOrganizationalLevel[],
      prefix = 'Reactivatable Tier',
    ) => {
      const res = await request(httpServer)
        .post('/v1/tier')
        .send({ name: uniqueName(prefix), organizationalLevels })
        .expect(201);
      return res.body;
    };

    /** Titles currently in the objective authoring dropdown. */
    const objectiveDropdownTitles = async (): Promise<string[]> => {
      const res = await request(httpServer)
        .get('/v1/assessment-level')
        .expect(200);
      return res.body.rows.map((r: any) => r.title);
    };

    it('reactivates a retired tier and returns it to the objective dropdown', async () => {
      activeTestUser.value = PLATFORM_ADMIN_USER;
      const tier = await createTier([EOrganizationalLevel.DIVISION]);

      await request(httpServer).patch(`/v1/tier/${tier.id}/retire`).expect(200);
      expect(await objectiveDropdownTitles()).not.toContain(tier.name);

      const res = await request(httpServer).patch(
        `/v1/tier/${tier.id}/reactivate`,
      );
      expect(res.status).toBe(200);
      expect(res.body).toMatchObject({ id: tier.id, isRetired: false });

      // Reactivated → reappears in the objective authoring dropdown (the Phase 8
      // tier-join filter now includes it again).
      expect(await objectiveDropdownTitles()).toContain(tier.name);
    });

    it('rejects reactivating an active tier → 280', async () => {
      activeTestUser.value = PLATFORM_ADMIN_USER;
      const tier = await createTier([EOrganizationalLevel.CLUSTER]);

      const res = await request(httpServer).patch(
        `/v1/tier/${tier.id}/reactivate`,
      );
      expect(res.status).toBe(409);
      expect(res.body.error_code).toBe(280);
    });

    it('restricts tier reactivate to Platform Admin and 404s an unknown id', async () => {
      activeTestUser.value = PLATFORM_ADMIN_USER;
      const tier = await createTier(
        [EOrganizationalLevel.CLUSTER],
        'Perm React',
      );
      await request(httpServer).patch(`/v1/tier/${tier.id}/retire`).expect(200);

      for (const user of [
        MANAGING_DIRECTOR_USER,
        HEAD_OF_DEPARTMENT_USER,
        STANDARD_USER_FIXTURE,
      ]) {
        activeTestUser.value = user;
        await request(httpServer)
          .patch(`/v1/tier/${tier.id}/reactivate`)
          .expect(403);
      }

      activeTestUser.value = PLATFORM_ADMIN_USER;
      const notFound = await request(httpServer).patch(
        '/v1/tier/99999/reactivate',
      );
      expect(notFound.status).toBe(404);
      expect(notFound.body.error_code).toBe(273);
    });
  });
});
