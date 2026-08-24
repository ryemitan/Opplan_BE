import { INestApplication } from '@nestjs/common';
import * as request from 'supertest';
import {
  activeTestUser,
  cleanTestDatabase,
  createAuthenticatedTestApp,
} from '../app-test.factory';
import {
  MANAGING_DIRECTOR_USER,
  PLATFORM_ADMIN_USER,
  STANDARD_USER_FIXTURE,
} from '../fixtures/user.fixtures';
import { seedTestUsers } from '../fixtures/db-seed';
import { getModelToken } from '@nestjs/sequelize';
import { Division } from '@common/database/models/division.model';
import { Department } from '@common/database/models/department.model';
import { ENTITY_CONVERSION_ERROR_VOCABULARY } from '@common/error-vocabularies/entity-conversion.error.vocabulary';
import { DIVISION_ERROR_VOCABULARY } from '@common/error-vocabularies/division.error.vocabulary';

/**
 * End-to-end tests for the Division CRUD endpoints.
 *
 * Routes (all prefixed with /v1 due to URI versioning):
 *   POST   /v1/division
 *   GET    /v1/division
 *   GET    /v1/division/:id
 *   PUT    /v1/division/:id
 *   DELETE /v1/division/:id
 *
 * Permission model:
 *   MANIPULATE_DIVISION (POST, PUT, DELETE): PLATFORM_ADMINISTRATOR only.
 *   VIEW_DIVISION       (GET, GET/:id):      PLATFORM_ADMINISTRATOR, MANAGING_DIRECTOR,
 *                                            DIVISION_ADMINISTRATOR, HEAD_OF_DEPARTMENT,
 *                                            DEPARTMENT_ADMINISTRATOR, EXECUTIVE,
 *                                            DELEGATED_AUTHORITY, PERSONAL_ASSISTANT.
 *   STANDARD_USER has neither permission → 403 on every endpoint.
 *
 * Division creation requires an existing cluster (clusterId FK).
 * Helpers createCluster() and createDivision() call the respective APIs as
 * the currently active user (must be PLATFORM_ADMINISTRATOR).
 */
describe('Division (e2e)', () => {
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

  // ─── Helpers ──────────────────────────────────────────────────────────────

  function makeClusterPayload() {
    const suffix = Math.random().toString(36).slice(2, 7).toUpperCase();
    return { shortName: `CL-${suffix}`, fullName: `Cluster ${suffix}` };
  }

  function makeDivisionPayload(
    clusterId: number,
    overrides: Partial<{ shortName: string; fullName: string }> = {},
  ) {
    const suffix = Math.random().toString(36).slice(2, 7).toUpperCase();
    return {
      shortName: `DV-${suffix}`,
      fullName: `Division ${suffix}`,
      clusterId,
      ...overrides,
    };
  }

  /** Creates a cluster via API as the currently active user. */
  async function createCluster(): Promise<{ id: number }> {
    const res = await request(httpServer)
      .post('/v1/cluster')
      .send(makeClusterPayload());
    expect(res.status).toBe(201);
    return res.body as { id: number };
  }

  /** Creates a division via API as the currently active user. */
  async function createDivision(
    clusterId: number,
    overrides: Partial<{ shortName: string; fullName: string }> = {},
  ): Promise<{ id: number }> {
    const res = await request(httpServer)
      .post('/v1/division')
      .send(makeDivisionPayload(clusterId, overrides));
    expect(res.status).toBe(201);
    return res.body as { id: number };
  }

  // ─── Permission guard ─────────────────────────────────────────────────────

  describe('Permission guard', () => {
    // STANDARD_USER has no VIEW_DIVISION or MANIPULATE_DIVISION permission.
    describe('STANDARD_USER → 403 on all endpoints', () => {
      beforeEach(() => {
        activeTestUser.value = STANDARD_USER_FIXTURE;
      });

      it('POST /v1/division returns 403', async () => {
        await request(httpServer)
          .post('/v1/division')
          .send({ shortName: 'X', fullName: 'X', clusterId: 1 })
          .expect(403);
      });

      it('GET /v1/division returns 403', async () => {
        await request(httpServer).get('/v1/division').expect(403);
      });

      it('GET /v1/division/:id returns 403', async () => {
        await request(httpServer).get('/v1/division/1').expect(403);
      });

      it('PUT /v1/division/:id returns 403', async () => {
        await request(httpServer)
          .put('/v1/division/1')
          .send({ fullName: 'Updated' })
          .expect(403);
      });

      it('DELETE /v1/division/:id returns 403', async () => {
        await request(httpServer).delete('/v1/division/1').expect(403);
      });
    });

    // MANAGING_DIRECTOR has VIEW_DIVISION but not MANIPULATE_DIVISION.
    describe('MANAGING_DIRECTOR → 403 on mutating endpoints', () => {
      beforeEach(() => {
        activeTestUser.value = MANAGING_DIRECTOR_USER;
      });

      it('POST /v1/division returns 403', async () => {
        await request(httpServer)
          .post('/v1/division')
          .send({ shortName: 'X', fullName: 'X', clusterId: 1 })
          .expect(403);
      });

      it('PUT /v1/division/:id returns 403', async () => {
        await request(httpServer)
          .put('/v1/division/1')
          .send({ fullName: 'Updated' })
          .expect(403);
      });

      it('DELETE /v1/division/:id returns 403', async () => {
        await request(httpServer).delete('/v1/division/1').expect(403);
      });
    });

    describe('MANAGING_DIRECTOR → 200 on read endpoints', () => {
      it('GET /v1/division returns 200', async () => {
        activeTestUser.value = MANAGING_DIRECTOR_USER;

        await request(httpServer)
          .get('/v1/division')
          .expect(200)
          .expect((res) => {
            expect(res.body).toMatchObject({
              rows: expect.any(Array),
              count: 0,
            });
          });
      });

      it('GET /v1/division/:id returns 200 for an existing division', async () => {
        // Create the division as PLATFORM_ADMIN first, then verify MANAGING_DIRECTOR can read it
        const cluster = await createCluster();
        const division = await createDivision(cluster.id);

        activeTestUser.value = MANAGING_DIRECTOR_USER;

        const res = await request(httpServer)
          .get(`/v1/division/${division.id}`)
          .expect(200);

        expect(res.body.id).toBe(division.id);
      });
    });
  });

  // ─── CRUD (PLATFORM_ADMINISTRATOR) ────────────────────────────────────────

  describe('CRUD (PLATFORM_ADMINISTRATOR)', () => {
    // POST /v1/division
    describe('POST /v1/division', () => {
      it('creates a division and returns its id', async () => {
        const cluster = await createCluster();

        const res = await request(httpServer)
          .post('/v1/division')
          .send(makeDivisionPayload(cluster.id))
          .expect(201);

        expect(typeof res.body.id).toBe('number');
      });

      it('returns 400 when shortName is missing', async () => {
        const cluster = await createCluster();
        const { shortName: _, ...payload } = makeDivisionPayload(cluster.id);

        await request(httpServer)
          .post('/v1/division')
          .send(payload)
          .expect(400);
      });

      it('returns 400 when fullName is missing', async () => {
        const cluster = await createCluster();
        const { fullName: _, ...payload } = makeDivisionPayload(cluster.id);

        await request(httpServer)
          .post('/v1/division')
          .send(payload)
          .expect(400);
      });

      it('returns 400 when clusterId is missing', async () => {
        const { clusterId: _, ...payload } = makeDivisionPayload(99);

        await request(httpServer)
          .post('/v1/division')
          .send(payload)
          .expect(400);
      });

      it('returns 400 when shortName is already taken', async () => {
        const cluster = await createCluster();
        const payload = makeDivisionPayload(cluster.id);

        await createDivision(cluster.id, { shortName: payload.shortName });

        const res = await request(httpServer)
          .post('/v1/division')
          .send(payload);
        expect(res.status).toBe(400);
      });

      it('returns 500 when clusterId does not exist', async () => {
        const payload = makeDivisionPayload(999999);

        const res = await request(httpServer)
          .post('/v1/division')
          .send(payload);
        // ClusterService.findById throws NotFoundException which becomes 500
        // inside the transaction catch block
        expect(res.status).toBeGreaterThanOrEqual(400);
      });
    });

    // GET /v1/division
    describe('GET /v1/division', () => {
      it('returns an empty result set when no divisions exist', async () => {
        const res = await request(httpServer).get('/v1/division').expect(200);

        expect(res.body).toMatchObject({ rows: [], count: 0 });
      });

      it('returns all created divisions', async () => {
        const cluster = await createCluster();
        await createDivision(cluster.id);
        await createDivision(cluster.id);

        const res = await request(httpServer).get('/v1/division').expect(200);

        expect(res.body.count).toBe(2);
        expect(res.body.rows).toHaveLength(2);
      });
    });

    // GET /v1/division/:id
    describe('GET /v1/division/:id', () => {
      it('returns the division for a valid id', async () => {
        const cluster = await createCluster();
        const { id } = await createDivision(cluster.id);

        const res = await request(httpServer)
          .get(`/v1/division/${id}`)
          .expect(200);

        expect(res.body.id).toBe(id);
      });

      it('returns 404 for a non-existent id', async () => {
        await request(httpServer).get('/v1/division/99999').expect(404);
      });
    });

    // PUT /v1/division/:id
    describe('PUT /v1/division/:id', () => {
      it('updates the fullName of a division', async () => {
        const cluster = await createCluster();
        const { id } = await createDivision(cluster.id);
        const newFullName = 'Updated Division Name';

        await request(httpServer)
          .put(`/v1/division/${id}`)
          .send({ fullName: newFullName })
          .expect(200);

        const res = await request(httpServer)
          .get(`/v1/division/${id}`)
          .expect(200);
        expect(res.body.fullName).toBe(newFullName);
      });

      it('returns 404 for a non-existent id', async () => {
        await request(httpServer)
          .put('/v1/division/99999')
          .send({ fullName: 'Ghost' })
          .expect(404);
      });
    });

    // DELETE /v1/division/:id
    describe('DELETE /v1/division/:id', () => {
      it('deletes an existing division', async () => {
        const cluster = await createCluster();
        const { id } = await createDivision(cluster.id);

        await request(httpServer).delete(`/v1/division/${id}`).expect(200);

        await request(httpServer).get(`/v1/division/${id}`).expect(404);
      });

      it('returns 404 for a non-existent id', async () => {
        await request(httpServer).delete('/v1/division/99999').expect(404);
      });
    });
  });

  // ─── Archiving (AOP-4875) ───────────────────────────────────────────────────
  // Mirrors the department archiving behaviour. Archived state is set directly
  // on the model — no API archives a division until conversion (P3/P5).
  describe('Archiving (AOP-4875)', () => {
    let divisionModel: typeof Division;
    let departmentModel: typeof Department;

    beforeEach(() => {
      divisionModel = app.get<typeof Division>(getModelToken(Division));
      departmentModel = app.get<typeof Department>(getModelToken(Department));
    });

    async function archive(id: number): Promise<void> {
      await divisionModel.update(
        { isArchived: true, archivedAt: new Date() },
        { where: { id } },
      );
    }

    // AOP-7082 AC 12.b/12.f — the default flipped: archived divisions are now
    // SHOWN on the admin list (greyed out by the FE) rather than hidden. Callers
    // that need live-only must ask for it (AC 12.a).
    it('archived division is listed by default and hidden under ACTIVE', async () => {
      const cluster = await createCluster();
      const { id } = await createDivision(cluster.id);
      await archive(id);

      const list = await request(httpServer).get('/v1/division').expect(200);
      expect(
        (list.body.rows as { id: number }[]).find((d) => d.id === id),
      ).toBeDefined();

      const active = await request(httpServer)
        .get('/v1/division?archiveStatus=ACTIVE')
        .expect(200);
      expect(
        (active.body.rows as { id: number }[]).find((d) => d.id === id),
      ).toBeUndefined();

      const detail = await request(httpServer)
        .get(`/v1/division/${id}`)
        .expect(200);
      expect(detail.body).toMatchObject({ id, isArchived: true });
    });

    it('update of archived division returns 400', async () => {
      const cluster = await createCluster();
      const { id } = await createDivision(cluster.id);
      await archive(id);

      const res = await request(httpServer)
        .put(`/v1/division/${id}`)
        .send({ fullName: 'Updated' });
      expect(res.status).toBe(400);
      expect(res.body.error_code).toBe(
        ENTITY_CONVERSION_ERROR_VOCABULARY.ENTITY_ARCHIVED.error_code,
      );
    });

    it('delete of archived division returns 400', async () => {
      const cluster = await createCluster();
      const { id } = await createDivision(cluster.id);
      await archive(id);

      const res = await request(httpServer).delete(`/v1/division/${id}`);
      expect(res.status).toBe(400);
      expect(res.body.error_code).toBe(
        ENTITY_CONVERSION_ERROR_VOCABULARY.ENTITY_ARCHIVED.error_code,
      );
    });

    it('excludes an archived child department from division detail while the division stays listed', async () => {
      const cluster = await createCluster();
      const { id: divisionId } = await createDivision(cluster.id);

      const suffix = Math.random().toString(36).slice(2, 7).toUpperCase();
      const deptRes = await request(httpServer)
        .post('/v1/department')
        .send({
          shortName: `DP-${suffix}`,
          fullName: `Department ${suffix}`,
          divisionId,
        });
      expect(deptRes.status).toBe(201);

      // Archive the division's only child department.
      await departmentModel.update(
        { isArchived: true, archivedAt: new Date() },
        { where: { id: deptRes.body.id } },
      );

      // The `where: { isArchived: false }` include is required:false, so the
      // division must survive (LEFT JOIN, not promoted to INNER) with 0 children.
      const list = await request(httpServer).get('/v1/division').expect(200);
      const listed = (list.body.rows as { id: number }[]).find(
        (d) => d.id === divisionId,
      );
      expect(listed).toBeDefined();

      const detail = await request(httpServer)
        .get(`/v1/division/${divisionId}`)
        .expect(200);
      expect(
        (detail.body.departments as { id: number }[]).some(
          (d) => d.id === deptRes.body.id,
        ),
      ).toBe(false);
    });

    it('lists active and archived divisions by default', async () => {
      const cluster = await createCluster();
      const { id: liveId } = await createDivision(cluster.id);
      const { id: archivedId } = await createDivision(cluster.id);
      await archive(archivedId);

      const res = await request(httpServer).get('/v1/division').expect(200);
      const rows = res.body.rows as { id: number; isArchived: boolean }[];

      expect(rows.map((d) => d.id)).toEqual(
        expect.arrayContaining([liveId, archivedId]),
      );
      expect(rows.find((d) => d.id === archivedId)?.isArchived).toBe(true);
      expect(rows.find((d) => d.id === liveId)?.isArchived).toBe(false);
    });

    it('narrows the divisions list by archive status', async () => {
      const cluster = await createCluster();
      const { id: liveId } = await createDivision(cluster.id);
      const { id: archivedId } = await createDivision(cluster.id);
      await archive(archivedId);

      const active = await request(httpServer)
        .get('/v1/division?archiveStatus=ACTIVE')
        .expect(200);
      const activeIds = (active.body.rows as { id: number }[]).map((d) => d.id);
      expect(activeIds).toContain(liveId);
      expect(activeIds).not.toContain(archivedId);

      const archived = await request(httpServer)
        .get('/v1/division?archiveStatus=ARCHIVED')
        .expect(200);
      const archivedIds = (archived.body.rows as { id: number }[]).map(
        (d) => d.id,
      );
      expect(archivedIds).toContain(archivedId);
      expect(archivedIds).not.toContain(liveId);
    });

    it('counts divisions consistently with the archive filter', async () => {
      const cluster = await createCluster();
      const { id: liveId } = await createDivision(cluster.id);
      const { id: archivedId } = await createDivision(cluster.id);
      await archive(archivedId);

      /**
       * `count` alone is a weak assertion here: the endpoint derives it from the
       * same where-clause as the rows in the same call (`allIds.length`), so
       * `count === rows.length` holds for any filter that returns a full page —
       * it cannot fail if a filter branch is wrong. What actually regresses is
       * the PARTITION: ACTIVE and ARCHIVED must be disjoint and together cover
       * ALL. That is what pins each branch of `buildArchiveStatusFilter`.
       */
      const listIds = async (query = ''): Promise<number[]> => {
        const res = await request(httpServer)
          .get(`/v1/division?limit=100${query ? `&${query}` : ''}`)
          .expect(200);
        expect(res.body.count).toBe((res.body.rows as unknown[]).length);
        return (res.body.rows as { id: number }[]).map((d) => d.id);
      };

      // Sequential, matching the rest of the suite — one shared test DB.
      const defaultIds = await listIds();
      const allIds = await listIds('archiveStatus=ALL');
      const activeIds = await listIds('archiveStatus=ACTIVE');
      const archivedIds = await listIds('archiveStatus=ARCHIVED');

      // Explicit ALL is the same thing as no filter at all.
      expect([...allIds].sort()).toEqual([...defaultIds].sort());
      // Disjoint…
      expect(activeIds.filter((id) => archivedIds.includes(id))).toEqual([]);
      // …and exhaustive.
      expect([...activeIds, ...archivedIds].sort()).toEqual([...allIds].sort());
      // And each side holds the row it should, so a filter that returns the
      // empty set cannot satisfy the two set laws above vacuously.
      expect(activeIds).toContain(liveId);
      expect(archivedIds).toContain(archivedId);
    });

    // ─── Archive provenance + downgrade eligibility (AOP-7082 AC 3, 12.d, 12.g) ──

    /** Real downgrade through the conversion endpoint, so provenance is written. */
    const downgrade = (divisionId: number, clusterId: number) =>
      request(httpServer)
        .post(`/v1/division/${divisionId}/convert-to-department`)
        .send({
          targetType: 'Department',
          clusterId,
          acknowledgeMissingPlans: true,
        });

    const rowFor = async (id: number, query = '') => {
      const res = await request(httpServer)
        .get(`/v1/division${query || '?archiveStatus=ALL'}&limit=100`)
        .expect(200);
      return (res.body.rows as Record<string, any>[]).find((d) => d.id === id);
    };

    it('exposes archive provenance on an archived division', async () => {
      const cluster = await createCluster();
      const { id } = await createDivision(cluster.id);

      expect((await downgrade(id, cluster.id)).status).toBe(201);

      const row = await rowFor(id);
      expect(row?.isArchived).toBe(true);
      // AC 12.d — timestamp plus the full name of the archiving user.
      expect(row?.archivedBy).toEqual({
        id: PLATFORM_ADMIN_USER.id,
        fullName: `${PLATFORM_ADMIN_USER.firstName} ${PLATFORM_ADMIN_USER.lastName}`,
      });
      expect(row?.archivedAt).toBeTruthy();
      // The raw columns must not appear alongside the shaped pair.
      expect(row).not.toHaveProperty('archivedById');
      expect(row).not.toHaveProperty('archivedRoleSnapshot');
    });

    it('reports null provenance for a live division on the list', async () => {
      const cluster = await createCluster();
      const { id } = await createDivision(cluster.id);

      const row = await rowFor(id);
      expect(row?.archivedBy).toBeNull();
      expect(row?.archivedRoles).toEqual([]);
    });

    it('reports canDowngrade false with ALREADY_ARCHIVED for an archived division', async () => {
      const cluster = await createCluster();
      const { id } = await createDivision(cluster.id);
      await archive(id);

      const row = await rowFor(id);
      expect(row?.canDowngrade).toBe(false);
      expect(row?.downgradeBlockReason).toBe('ALREADY_ARCHIVED');
    });

    it('reports canDowngrade false with HAS_CHILD_DEPARTMENTS for a parent division', async () => {
      const cluster = await createCluster();
      const { id } = await createDivision(cluster.id);
      const dept = await request(httpServer)
        .post('/v1/department')
        .send({
          shortName: `DEP-${Date.now().toString(36).slice(-5).toUpperCase()}`,
          fullName: 'Child Department',
          divisionId: id,
        });
      expect(dept.status).toBe(201);

      const row = await rowFor(id);
      expect(row?.canDowngrade).toBe(false);
      expect(row?.downgradeBlockReason).toBe('HAS_CHILD_DEPARTMENTS');
    });

    it('reports canDowngrade true for a clean division', async () => {
      const cluster = await createCluster();
      const { id } = await createDivision(cluster.id);

      const row = await rowFor(id);
      expect(row?.canDowngrade).toBe(true);
      expect(row?.downgradeBlockReason).toBeUndefined();
    });

    it('rejects the removed includeArchived flag', async () => {
      // Global ValidationPipe runs forbidNonWhitelisted, so the retired flag is
      // a 400 rather than being silently ignored — FE finds out immediately.
      await request(httpServer)
        .get('/v1/division?includeArchived=true')
        .expect(400);
    });

    // AOP-4875 P6 regression: the conversion feature must not weaken the
    // pre-existing deletion guards for live org structure.
    it('still blocks deletion of a division with child departments', async () => {
      const cluster = await createCluster();
      const { id: divisionId } = await createDivision(cluster.id);

      const suffix = Math.random().toString(36).slice(2, 7).toUpperCase();
      await request(httpServer)
        .post('/v1/department')
        .send({
          shortName: `DP-${suffix}`,
          fullName: `Department ${suffix}`,
          divisionId,
        })
        .expect(201);

      const res = await request(httpServer).delete(
        `/v1/division/${divisionId}`,
      );
      expect(res.status).toBe(400);
      expect(res.body.error_code).toBe(
        DIVISION_ERROR_VOCABULARY.DIVISION_CAN_NOT_BE_DELETED.error_code,
      );

      // The division is untouched — still live and listed.
      const detail = await request(httpServer)
        .get(`/v1/division/${divisionId}`)
        .expect(200);
      expect(detail.body.isArchived).toBe(false);
    });
    // ─── Converted-division delete guard (AOP-6910 AC 13) ────────────────────

    /**
     * Produces a real upgrade successor by calling the **actual** convert
     * endpoint, then flags the archived predecessor's `hasAnOpPlan`.
     *
     * The first version of this helper hand-wired the link with
     * `divisionModel.update({ convertedToDepartmentId })` — a state the upgrade
     * never produces (that column belongs to the demotion). Both the guard and
     * the flag read the predecessor, so the fabricated fixture made two broken
     * features look green until a live QA run caught them. Going through the
     * endpoint means the fixture can never drift from the product again.
     */
    async function upgradeDepartmentToDivision(
      clusterId: number,
      predecessorHasOpPlan: boolean,
    ): Promise<{ departmentId: number; divisionId: number }> {
      const suffix = Math.random().toString(36).slice(2, 7).toUpperCase();
      const dept = await request(httpServer)
        .post('/v1/department')
        .send({
          shortName: `PRE-${suffix}`,
          fullName: `Predecessor ${suffix}`,
          clusterId,
        });
      expect(dept.status).toBe(201);
      const departmentId = dept.body.id as number;

      const converted = await request(httpServer)
        .post(`/v1/department/${departmentId}/convert-to-division`)
        .send({ clusterId, acknowledgeMissingPlans: true });
      expect(converted.status).toBe(201);
      const divisionId = converted.body.id as number;

      // The archived predecessor's plan history is what AC 13 keys on. Set after
      // the upgrade so the conversion approval gate does not reject it.
      await departmentModel.update(
        { hasAnOpPlan: predecessorHasOpPlan },
        { where: { id: departmentId } },
      );
      return { departmentId, divisionId };
    }

    it('records the predecessor link on the department, not the division', async () => {
      const cluster = await createCluster();
      const { departmentId, divisionId } = await upgradeDepartmentToDivision(
        cluster.id,
        false,
      );

      // The direction that actually exists after an upgrade.
      const dept = await departmentModel.findByPk(departmentId);
      expect(dept?.isArchived).toBe(true);
      expect(dept?.convertedToDivisionId).toBe(divisionId);

      // The demotion's column stays NULL — anything reading it to mean
      // "came from a department" is broken.
      const division = await divisionModel.findByPk(divisionId);
      expect(division?.convertedToDepartmentId).toBeNull();
    });

    it('blocks deleting a converted division with historical OP plans', async () => {
      const cluster = await createCluster();
      const { divisionId } = await upgradeDepartmentToDivision(
        cluster.id,
        true,
      );

      const res = await request(httpServer).delete(
        `/v1/division/${divisionId}`,
      );

      expect(res.status).toBe(400);
      expect(res.body.error_code).toBe(
        DIVISION_ERROR_VOCABULARY
          .DIVISION_LINKED_TO_ARCHIVED_DEPARTMENT_CANNOT_DELETE.error_code,
      );

      // Still live, and the response advertises why Delete is disabled.
      const detail = await request(httpServer)
        .get(`/v1/division/${divisionId}`)
        .expect(200);
      expect(detail.body.isArchived).toBe(false);
      expect(detail.body.canDelete).toBe(false);
      expect(detail.body.deleteBlockReason).toBe('PREDECESSOR_HAS_OP_PLANS');
    });

    it('allows deleting a converted division whose predecessor never planned', async () => {
      const cluster = await createCluster();
      const { divisionId } = await upgradeDepartmentToDivision(
        cluster.id,
        false,
      );

      const detail = await request(httpServer)
        .get(`/v1/division/${divisionId}`)
        .expect(200);
      expect(detail.body.canDelete).toBe(true);
      expect(detail.body.deleteBlockReason).toBeUndefined();

      await request(httpServer)
        .delete(`/v1/division/${divisionId}`)
        .expect(200);
    });

    // ─── Past-year restriction (AOP-6910 AC 10.a.vi) ─────────────────────────

    it('hides past years from a real upgrade successor but not a manual division', async () => {
      const cluster = await createCluster();
      const { divisionId } = await upgradeDepartmentToDivision(
        cluster.id,
        false,
      );
      const { id: manualDivisionId } = await createDivision(cluster.id);
      const currentYear = new Date().getFullYear();

      const converted = await request(httpServer)
        .get(`/v1/operation-plan/available/years/${divisionId}`)
        .query({ entityType: 'Division' })
        .expect(200);
      expect(
        (converted.body as number[]).filter((y) => y < currentYear),
      ).toEqual([]);

      const manual = await request(httpServer)
        .get(`/v1/operation-plan/available/years/${manualDivisionId}`)
        .query({ entityType: 'Division' })
        .expect(200);
      expect(
        (manual.body as number[]).filter((y) => y < currentYear).length,
      ).toBeGreaterThan(0);
    });

    // ─── canDelete must agree with the endpoint ──────────────────────────────

    it('flags a division whose only child department is archived as undeletable', async () => {
      // department.divisionId is ON DELETE CASCADE, so deleting this division
      // would delete the archived child with it — deleteById blocks, and the
      // flag must say so rather than reporting canDelete: true.
      const cluster = await createCluster();
      const { id: parentDivisionId } = await createDivision(cluster.id);
      const suffix = Math.random().toString(36).slice(2, 7).toUpperCase();
      const child = await request(httpServer)
        .post('/v1/department')
        .send({
          shortName: `CH-${suffix}`,
          fullName: `Child ${suffix}`,
          divisionId: parentDivisionId,
        });
      expect(child.status).toBe(201);
      await request(httpServer)
        .post(`/v1/department/${child.body.id}/convert-to-division`)
        .send({ clusterId: cluster.id, acknowledgeMissingPlans: true })
        .expect(201);

      const detail = await request(httpServer)
        .get(`/v1/division/${parentDivisionId}`)
        .expect(200);
      expect(detail.body.canDelete).toBe(false);
      expect(detail.body.deleteBlockReason).toBe('HAS_ASSOCIATIONS');

      const res = await request(httpServer).delete(
        `/v1/division/${parentDivisionId}`,
      );
      expect(res.status).toBe(400);
    });
  });
});
