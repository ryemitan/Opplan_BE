import { INestApplication } from '@nestjs/common';
import * as request from 'supertest';
import {
  activeTestUser,
  cleanTestDatabase,
  createAuthenticatedTestApp,
} from '../app-test.factory';
import {
  PLATFORM_ADMIN_USER,
  STANDARD_USER_FIXTURE,
} from '../fixtures/user.fixtures';
import { seedTestUsers } from '../fixtures/db-seed';
import { EWorkEntityTypeId } from '../../src/common/enums/work-entity.enum';

type WorkEntityTreeNode = {
  id: number;
  name: string;
  typeId: number;
  children?: WorkEntityTreeNode[];
};

/**
 * End-to-end tests for core Work Entity HTTP endpoints.
 *
 * Routes (URI version /v1):
 *   POST   /v1/work-entity
 *   GET    /v1/work-entity
 *   PUT    /v1/work-entity/:id
 *   DELETE /v1/work-entity/:id
 *
 * Permissions: real CheckPermissionGuard + CASL. PLATFORM_ADMINISTRATOR has
 * full work-entity scope in getPermissions. STANDARD_USER has VIEW+CREATE
 * only (no UPDATE/DELETE on WorkEntityPermissionEntity).
 *
 * Reference data: `work_entity_type` rows (ids 1–4) are preserved by
 * database-cleaner.ts so FK inserts succeed after each truncate.
 */
describe('WorkEntity (e2e)', () => {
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

  function randomSuffix(): string {
    return Math.random().toString(36).slice(2, 9).toUpperCase();
  }

  async function createInitiativeRoot(
    overrides: Partial<{ name: string }> = {},
  ): Promise<{ id: number; name: string }> {
    const suffix = randomSuffix();
    const name = overrides.name ?? `E2E Initiative ${suffix}`;
    const res = await request(httpServer)
      .post('/v1/work-entity')
      .send({
        name,
        typeId: EWorkEntityTypeId.INITIATIVE,
        ...overrides,
      });
    expect(res.status).toBe(201);
    expect(typeof res.body.id).toBe('number');
    return { id: res.body.id, name };
  }

  function collectNames(nodes: WorkEntityTreeNode[]): string[] {
    const out: string[] = [];
    const walk = (n: WorkEntityTreeNode) => {
      out.push(n.name);
      (n.children ?? []).forEach(walk);
    };
    nodes.forEach(walk);
    return out;
  }

  function treeContainsName(
    roots: WorkEntityTreeNode[],
    predicate: (name: string) => boolean,
  ): boolean {
    return collectNames(roots).some(predicate);
  }

  describe('Permission guard', () => {
    describe('STANDARD_USER', () => {
      beforeEach(() => {
        activeTestUser.value = STANDARD_USER_FIXTURE;
      });

      it('PUT /v1/work-entity/:id returns 403', async () => {
        activeTestUser.value = PLATFORM_ADMIN_USER;
        const { id } = await createInitiativeRoot();

        activeTestUser.value = STANDARD_USER_FIXTURE;
        await request(httpServer)
          .put(`/v1/work-entity/${id}`)
          .send({ name: 'Should not update' })
          .expect(403);
      });

      it('DELETE /v1/work-entity/:id returns 403', async () => {
        activeTestUser.value = PLATFORM_ADMIN_USER;
        const { id } = await createInitiativeRoot();

        activeTestUser.value = STANDARD_USER_FIXTURE;
        await request(httpServer).delete(`/v1/work-entity/${id}`).expect(403);
      });
    });
  });

  describe('CRUD (PLATFORM_ADMINISTRATOR)', () => {
    describe('POST /v1/work-entity', () => {
      it('creates an INITIATIVE root and returns id', async () => {
        const { id, name } = await createInitiativeRoot();
        expect(id).toBeGreaterThan(0);
        expect(name.length).toBeGreaterThan(0);
      });

      it('returns 400 when name is missing', async () => {
        await request(httpServer)
          .post('/v1/work-entity')
          .send({ typeId: EWorkEntityTypeId.INITIATIVE })
          .expect(400);
      });

      it('returns 400 when typeId is missing', async () => {
        await request(httpServer)
          .post('/v1/work-entity')
          .send({ name: 'Orphan name only' })
          .expect(400);
      });
    });

    describe('GET /v1/work-entity', () => {
      it('returns empty tree when no work entities exist', async () => {
        const res = await request(httpServer)
          .get('/v1/work-entity')
          .query({ page: 1, limit: 50 })
          .expect(200);

        expect(res.body).toMatchObject({ rows: [], count: 0 });
      });

      it('returns created initiative in the tree', async () => {
        const { id, name } = await createInitiativeRoot();

        const res = await request(httpServer)
          .get('/v1/work-entity')
          .query({ page: 1, limit: 50 })
          .expect(200);

        expect(res.body.count).toBeGreaterThanOrEqual(1);
        const rows = res.body.rows as WorkEntityTreeNode[];
        const found = rows.some((r) => r.id === id && r.name === name);
        expect(found).toBe(true);
      });
    });

    describe('GET /v1/work-entity fuzzy search', () => {
      it('finds initiative by substring of name via search query', async () => {
        const suffix = randomSuffix();
        const fullName = `Improve performance e2e ${suffix}`;
        await createInitiativeRoot({ name: fullName });

        const res = await request(httpServer)
          .get('/v1/work-entity')
          .query({ page: 1, limit: 50, search: 'improve' })
          .expect(200);

        const rows = res.body.rows as WorkEntityTreeNode[];
        expect(
          treeContainsName(rows, (n) => n.toLowerCase().includes('improve')),
        ).toBe(true);
      });

      it('finds initiative when query is a light typo of part of the name', async () => {
        const suffix = randomSuffix();
        const fullName = `Improvement plan e2e ${suffix}`;
        await createInitiativeRoot({ name: fullName });

        const res = await request(httpServer)
          .get('/v1/work-entity')
          .query({ page: 1, limit: 50, search: 'impove' })
          .expect(200);

        const rows = res.body.rows as WorkEntityTreeNode[];
        expect(treeContainsName(rows, (n) => n.includes(suffix))).toBe(true);
      });

      it('finds initiative when multi-word query matches all tokens', async () => {
        const suffix1 = randomSuffix();
        const suffix2 = randomSuffix();
        await createInitiativeRoot({ name: `Alpha Beta e2e ${suffix1}` });
        await createInitiativeRoot({ name: `Other Beta e2e ${suffix2}` });

        const res = await request(httpServer)
          .get('/v1/work-entity')
          .query({ page: 1, limit: 50, search: 'Alpha Beta' })
          .expect(200);

        const rows = res.body.rows as WorkEntityTreeNode[];
        expect(treeContainsName(rows, (n) => n.includes(suffix1))).toBe(true);
        expect(treeContainsName(rows, (n) => n.includes(suffix2))).toBe(false);
      });

      it('finds initiative when multi-word query has typo on first token', async () => {
        const suffix = randomSuffix();
        await createInitiativeRoot({ name: `Alpha Beta e2e ${suffix}` });

        const res = await request(httpServer)
          .get('/v1/work-entity')
          .query({ page: 1, limit: 50, search: 'Alfa Beta' })
          .expect(200);

        const rows = res.body.rows as WorkEntityTreeNode[];
        expect(treeContainsName(rows, (n) => n.includes(suffix))).toBe(true);
      });
    });

    // AOP-6903 — substring search on name / type / responsible + hierarchy expand.
    // Name keeps fuzzy (covered above); these gate the additive type/responsible
    // matching, the child-expands-parent behaviour, scope, and the 2-char guard.
    describe('GET /v1/work-entity substring search (type / responsible)', () => {
      async function createChild(
        parentId: number,
        typeId: EWorkEntityTypeId,
        name: string,
        responsibleDepartmentId?: number,
      ): Promise<number> {
        const res = await request(httpServer)
          .post('/v1/work-entity')
          .send({ name, typeId, parentId, responsibleDepartmentId });
        expect(res.status).toBe(201);
        return res.body.id;
      }

      /** Creates cluster→division→department, returns the department id. */
      async function createDepartmentWithShortName(
        shortName: string,
      ): Promise<number> {
        const cluster = await request(httpServer)
          .post('/v1/cluster')
          .send({
            shortName: `CL${shortName}`,
            fullName: `Cluster ${shortName}`,
          })
          .expect(201);
        const division = await request(httpServer)
          .post('/v1/division')
          .send({
            shortName: `DV${shortName}`,
            fullName: `Division ${shortName}`,
            clusterId: cluster.body.id,
          })
          .expect(201);
        const department = await request(httpServer)
          .post('/v1/department')
          .send({
            shortName,
            fullName: `Department ${shortName}`,
            divisionId: division.body.id,
          })
          .expect(201);
        return department.body.id;
      }

      it('child match returns expanded parent hierarchy', async () => {
        const s = randomSuffix();
        const { id: initiativeId } = await createInitiativeRoot({
          name: `Zeta Initiative ${s}`,
        });
        // Child name is the only thing matching the search; parent name is not.
        await createChild(
          initiativeId,
          EWorkEntityTypeId.PROGRAMME,
          `FindMeChild ${s}`,
        );

        const res = await request(httpServer)
          .get('/v1/work-entity')
          .query({ page: 1, limit: 50, pageSearch: 'findmechild' })
          .expect(200);

        const rows = res.body.rows as WorkEntityTreeNode[];
        const root = rows.find((r) => r.id === initiativeId);
        expect(root).toBeDefined();
        expect(
          (root!.children ?? []).some((c) => c.name.includes('FindMeChild')),
        ).toBe(true);
      });

      it('parent match returns its full subtree (children included)', async () => {
        const s = randomSuffix();
        const { id: initiativeId } = await createInitiativeRoot({
          name: `Rootmatch Initiative ${s}`,
        });
        // Child name does NOT contain the search term; it must still come back
        // because the parent matched.
        await createChild(
          initiativeId,
          EWorkEntityTypeId.PROGRAMME,
          `Unrelated Programme ${s}`,
        );

        const res = await request(httpServer)
          .get('/v1/work-entity')
          .query({ page: 1, limit: 50, pageSearch: 'rootmatch' })
          .expect(200);

        const rows = res.body.rows as WorkEntityTreeNode[];
        const root = rows.find((r) => r.id === initiativeId);
        expect(root).toBeDefined();
        expect(
          (root!.children ?? []).some((c) =>
            c.name.includes('Unrelated Programme'),
          ),
        ).toBe(true);
      });

      it('searches elements by type and responsible', async () => {
        const s = randomSuffix();
        const shortName = `RS${s}`.slice(0, 10);
        const departmentId = await createDepartmentWithShortName(shortName);
        // Standalone Key Activity; name carries neither the type words nor the
        // short name, so each match can only come from its own field.
        await request(httpServer)
          .post('/v1/work-entity')
          .send({
            name: `Zulu ${s}`,
            typeId: EWorkEntityTypeId.KEY_ACTIVITY,
            responsibleDepartmentId: departmentId,
          })
          .expect(201);

        // by type label ("Key Activity" → typeId 4)
        const byType = await request(httpServer)
          .get('/v1/work-entity')
          .query({
            page: 1,
            limit: 50,
            pageSearch: 'key activity',
            showStandaloneKeyActivities: true,
          })
          .expect(200);
        expect(treeContainsName(byType.body.rows, (n) => n.includes(s))).toBe(
          true,
        );

        // by responsible short name
        const byResp = await request(httpServer)
          .get('/v1/work-entity')
          .query({
            page: 1,
            limit: 50,
            pageSearch: shortName,
            showStandaloneKeyActivities: true,
          })
          .expect(200);
        expect(treeContainsName(byResp.body.rows, (n) => n.includes(s))).toBe(
          true,
        );
      });

      it('work-entity search stays within permission scope', async () => {
        const s = randomSuffix();
        const departmentId = await createDepartmentWithShortName(
          `SC${s}`.slice(0, 10),
        );
        await request(httpServer)
          .post('/v1/work-entity')
          .send({
            name: `Secret ${s}`,
            typeId: EWorkEntityTypeId.KEY_ACTIVITY,
            responsibleDepartmentId: departmentId,
          })
          .expect(201);

        // Admin (full scope) finds it.
        const adminRes = await request(httpServer)
          .get('/v1/work-entity')
          .query({
            page: 1,
            limit: 50,
            pageSearch: 'secret',
            showStandaloneKeyActivities: true,
          })
          .expect(200);
        expect(treeContainsName(adminRes.body.rows, (n) => n.includes(s))).toBe(
          true,
        );

        // Standard user is not assigned to the responsible dept → the gated
        // Key Activity is outside their scope, so search must not surface it.
        activeTestUser.value = STANDARD_USER_FIXTURE;
        const userRes = await request(httpServer)
          .get('/v1/work-entity')
          .query({
            page: 1,
            limit: 50,
            pageSearch: 'secret',
            showStandaloneKeyActivities: true,
          })
          .expect(200);
        expect(treeContainsName(userRes.body.rows, (n) => n.includes(s))).toBe(
          false,
        );
      });

      it('rejects work-entity page search under 2 characters', async () => {
        await request(httpServer)
          .get('/v1/work-entity')
          .query({ page: 1, limit: 50, pageSearch: 'a' })
          .expect(400);
      });

      // The reason pageSearch exists: it must be a regular substring match, NOT
      // fuzzy. A near-miss typo that the legacy fuzzy `search` still catches
      // must NOT surface under pageSearch. (Guards the AOP-6891 dev finding
      // where "Extermii" fuzzy-matched "Extermitatus".)
      it('pageSearch is a regular substring match, not fuzzy', async () => {
        const s = randomSuffix();
        await createInitiativeRoot({ name: `Extermitatus ${s}` });

        // 'extermii' is a fuzzy near-match but not a substring → excluded.
        const page = await request(httpServer)
          .get('/v1/work-entity')
          .query({ page: 1, limit: 50, pageSearch: 'extermii' })
          .expect(200);
        expect(treeContainsName(page.body.rows, (n) => n.includes(s))).toBe(
          false,
        );

        // Same term on the legacy fuzzy `search` still matches — proves the two
        // params are wired to different matchers.
        const fuzzy = await request(httpServer)
          .get('/v1/work-entity')
          .query({ page: 1, limit: 50, search: 'extermii' })
          .expect(200);
        expect(treeContainsName(fuzzy.body.rows, (n) => n.includes(s))).toBe(
          true,
        );
      });

      it('by-type picker search behaviour unchanged (still fuzzy)', async () => {
        const suffix = randomSuffix();
        await createInitiativeRoot({ name: `Improvement plan e2e ${suffix}` });

        // 'impove' is a typo, not a substring — proves the picker path kept fuzzy.
        const res = await request(httpServer)
          .get(`/v1/work-entity/by-type/${EWorkEntityTypeId.INITIATIVE}`)
          .query({ page: 1, limit: 50, search: 'impove' })
          .expect(200);

        expect(
          (res.body.rows as { name: string }[]).some((r) =>
            r.name.includes(suffix),
          ),
        ).toBe(true);
      });
    });

    describe('GET /v1/work-entity/by-type/:typeId fuzzy search', () => {
      it('returns minimal rows matching by-type fuzzy search', async () => {
        const suffix = randomSuffix();
        await createInitiativeRoot({ name: `Improvement plan e2e ${suffix}` });
        await createInitiativeRoot({ name: `Activity log e2e ${suffix}` });

        const res = await request(httpServer)
          .get(`/v1/work-entity/by-type/${EWorkEntityTypeId.INITIATIVE}`)
          .query({ page: 1, limit: 50, search: 'impove' })
          .expect(200);

        expect(res.body).toMatchObject({
          rows: expect.any(Array),
          count: expect.any(Number),
        });

        const rows = res.body.rows as Array<{
          id: number;
          typeId: number;
          name: string;
        }>;
        expect(rows.length).toBeGreaterThan(0);
        expect(rows.some((r) => r.name.includes(suffix))).toBe(true);
        expect(
          rows.every((r) => r.typeId === EWorkEntityTypeId.INITIATIVE),
        ).toBe(true);
      });

      it('finds camelCase name when query is a 3-char typo of an inner word (e.g. nwe → SomeNewActivity)', async () => {
        const suffix = randomSuffix();
        const fullName = `SomeNewActivity e2e ${suffix}`;
        await createInitiativeRoot({ name: fullName });

        const res = await request(httpServer)
          .get(`/v1/work-entity/by-type/${EWorkEntityTypeId.INITIATIVE}`)
          .query({ page: 1, limit: 50, search: 'nwe' })
          .expect(200);

        const rows = res.body.rows as Array<{
          id: number;
          typeId: number;
          name: string;
        }>;
        expect(rows.some((r) => r.name.includes(suffix))).toBe(true);
      });

      it('returns only initiatives matching all tokens in multi-word search', async () => {
        const suffix1 = randomSuffix();
        const suffix2 = randomSuffix();
        await createInitiativeRoot({ name: `Alpha Beta e2e ${suffix1}` });
        await createInitiativeRoot({ name: `Other Beta e2e ${suffix2}` });

        const res = await request(httpServer)
          .get(`/v1/work-entity/by-type/${EWorkEntityTypeId.INITIATIVE}`)
          .query({ page: 1, limit: 50, search: 'Alpha Beta' })
          .expect(200);

        const rows = res.body.rows as Array<{
          id: number;
          typeId: number;
          name: string;
        }>;
        expect(rows.some((r) => r.name.includes(suffix1))).toBe(true);
        expect(rows.some((r) => r.name.includes(suffix2))).toBe(false);
      });

      it('finds initiative when multi-word by-type search has typo on first token', async () => {
        const suffix = randomSuffix();
        await createInitiativeRoot({ name: `Alpha Beta e2e ${suffix}` });

        const res = await request(httpServer)
          .get(`/v1/work-entity/by-type/${EWorkEntityTypeId.INITIATIVE}`)
          .query({ page: 1, limit: 50, search: 'Alfa Beta' })
          .expect(200);

        const rows = res.body.rows as Array<{
          id: number;
          typeId: number;
          name: string;
        }>;
        expect(rows.some((r) => r.name.includes(suffix))).toBe(true);
      });
    });

    describe('PUT /v1/work-entity/:id', () => {
      it('updates the name of an initiative', async () => {
        const { id } = await createInitiativeRoot();
        const updated = `Renamed initiative ${randomSuffix()}`;

        const putRes = await request(httpServer)
          .put(`/v1/work-entity/${id}`)
          .send({ name: updated })
          .expect(200);

        expect(putRes.body.name).toBe(updated);

        const getRes = await request(httpServer)
          .get('/v1/work-entity')
          .query({ page: 1, limit: 50 })
          .expect(200);

        const rows = getRes.body.rows as WorkEntityTreeNode[];
        const node = rows.find((r) => r.id === id);
        expect(node?.name).toBe(updated);
      });

      it('returns 404 for a non-existent id', async () => {
        await request(httpServer)
          .put('/v1/work-entity/999999999')
          .send({ name: 'Ghost' })
          .expect(404);
      });
    });

    describe('DELETE /v1/work-entity/:id', () => {
      it('deletes a leaf initiative', async () => {
        const { id } = await createInitiativeRoot();

        await request(httpServer).delete(`/v1/work-entity/${id}`).expect(200);

        const res = await request(httpServer)
          .get('/v1/work-entity')
          .query({ page: 1, limit: 50 })
          .expect(200);

        const rows = res.body.rows as WorkEntityTreeNode[];
        expect(rows.some((r) => r.id === id)).toBe(false);
      });

      it('returns 404 for a non-existent id', async () => {
        await request(httpServer)
          .delete('/v1/work-entity/999999999')
          .expect(404);
      });
    });
  });
});
