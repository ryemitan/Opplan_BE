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
