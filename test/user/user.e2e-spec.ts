import { INestApplication } from '@nestjs/common';
import * as request from 'supertest';
import {
  activeTestUser,
  cleanTestDatabase,
  createAuthenticatedTestApp,
} from '../app-test.factory';
import {
  HEAD_OF_DEPARTMENT_USER,
  MANAGING_DIRECTOR_USER,
  PLATFORM_ADMIN_USER,
  STANDARD_USER_FIXTURE,
} from '../fixtures/user.fixtures';
import { seedTestUsers } from '../fixtures/db-seed';
import { ERole } from '../../src/modules/user-role/enums/role.enum';
import { EUserAssignment } from '../../src/modules/user/enums/user-assignment.enum';

/**
 * End-to-end tests for the User CRUD endpoints.
 *
 * Routes (all prefixed with /v1 due to URI versioning):
 *   POST   /v1/user
 *   GET    /v1/user/me
 *   GET    /v1/user/shortname
 *   GET    /v1/user
 *   GET    /v1/user/manpower
 *   PUT    /v1/user/:id
 *   DELETE /v1/user/:id
 *   POST   /v1/user/activate/:id
 *   POST   /v1/user/logout
 *
 * Permission model:
 *   MANIPULATE_USER (POST, PUT, DELETE, POST /activate): PLATFORM_ADMINISTRATOR only.
 *   READ_USER (GET list): PLATFORM_ADMINISTRATOR, MANAGING_DIRECTOR,
 *     HEAD_OF_DEPARTMENT_OR_MANAGEMENT_UNIT.
 *   GET_MAN_POWER (GET /manpower): all roles except none (STANDARD_USER included).
 *   GET /me, GET /shortname, POST /logout: any authenticated user via OktaAuthGuard.
 *
 * Service-level notes:
 *   - create/update always prepend STANDARD_USER to the roles array.
 *   - CLUSTER assignment allows: STANDARD_USER, PLATFORM_ADMINISTRATOR, CRR_ADMINISTRATOR.
 *   - A user cannot update or deactivate themselves (400).
 *   - The seeded job_title row (id = 1) is used for all created users.
 *   - A cluster must exist before creating a cluster-assigned user.
 */
describe('User (e2e)', () => {
  let app: INestApplication;
  let httpServer: any;

  beforeAll(async () => {
    app = await createAuthenticatedTestApp();
    await app.init();
    httpServer = app.getHttpServer();
    // Ensure the suite starts from a clean slate even when run after other suites
    // that may not have cleaned up properly.
    await cleanTestDatabase(app);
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

  // ─── Helpers ────────────────────────────────────────────────────────────────

  /** Creates a cluster and returns its id — required for user creation. */
  async function createCluster(): Promise<{ id: number }> {
    const suffix = Math.random().toString(36).slice(2, 7).toUpperCase();
    const res = await request(httpServer)
      .post('/v1/cluster')
      .send({
        shortName: `UC-${suffix}`,
        fullName: `User Test Cluster ${suffix}`,
      });
    expect(res.status).toBe(201);
    return res.body as { id: number };
  }

  /** Builds a valid CreateUserDto payload for a cluster-assigned user. */
  function makeUserPayload(
    clusterId: number,
    overrides: Partial<{
      email: string;
      employeeId: string;
      firstName: string;
      lastName: string;
    }> = {},
  ) {
    const suffix = Math.random().toString(36).slice(2, 7);
    return {
      firstName: 'E2E',
      lastName: 'User',
      email: `e2e-${suffix}@test.com`,
      employeeId: `EMP-${suffix}`,
      assignment: EUserAssignment.CLUSTER,
      assignmentId: clusterId,
      roles: [ERole.PLATFORM_ADMINISTRATOR],
      jobTitleId: 1,
      ...overrides,
    };
  }

  /** Creates a user as the current active user, returns its id and email. */
  async function createUser(
    clusterId: number,
    overrides: Parameters<typeof makeUserPayload>[1] = {},
  ): Promise<{ id: number; email: string }> {
    const payload = makeUserPayload(clusterId, overrides);
    const res = await request(httpServer).post('/v1/user').send(payload);
    expect(res.status).toBe(201);
    return { id: res.body.id, email: payload.email };
  }

  // ─── Permission guard ────────────────────────────────────────────────────────

  describe('Permission guard', () => {
    // STANDARD_USER has GET_MAN_POWER but NOT MANIPULATE_USER or READ_USER
    describe('STANDARD_USER', () => {
      beforeEach(() => {
        activeTestUser.value = STANDARD_USER_FIXTURE;
      });

      it('POST /v1/user returns 403', async () => {
        await request(httpServer).post('/v1/user').send({}).expect(403);
      });

      it('GET /v1/user returns 403', async () => {
        await request(httpServer).get('/v1/user').expect(403);
      });

      it('GET /v1/user/manpower returns 200', async () => {
        activeTestUser.value = STANDARD_USER_FIXTURE;
        const res = await request(httpServer)
          .get('/v1/user/manpower')
          .expect(200);
        expect(res.body).toMatchObject({
          rows: expect.any(Array),
          count: expect.any(Number),
        });
      });

      it('PUT /v1/user/:id returns 403', async () => {
        await request(httpServer).put('/v1/user/1').send({}).expect(403);
      });

      it('DELETE /v1/user/:id returns 403', async () => {
        await request(httpServer).delete('/v1/user/1').expect(403);
      });

      it('POST /v1/user/activate/:id returns 403', async () => {
        await request(httpServer).post('/v1/user/activate/1').expect(403);
      });
    });

    // MANAGING_DIRECTOR has READ_USER and GET_MAN_POWER but NOT MANIPULATE_USER
    describe('MANAGING_DIRECTOR', () => {
      beforeEach(() => {
        activeTestUser.value = MANAGING_DIRECTOR_USER;
      });

      it('POST /v1/user returns 403', async () => {
        await request(httpServer).post('/v1/user').send({}).expect(403);
      });

      it('GET /v1/user returns 200', async () => {
        activeTestUser.value = MANAGING_DIRECTOR_USER;
        const res = await request(httpServer).get('/v1/user').expect(200);
        expect(res.body).toMatchObject({
          rows: expect.any(Array),
          count: expect.any(Number),
        });
      });

      it('GET /v1/user/manpower returns 200', async () => {
        activeTestUser.value = MANAGING_DIRECTOR_USER;
        const res = await request(httpServer)
          .get('/v1/user/manpower')
          .expect(200);
        expect(res.body).toMatchObject({
          rows: expect.any(Array),
          count: expect.any(Number),
        });
      });

      it('PUT /v1/user/:id returns 403', async () => {
        await request(httpServer).put('/v1/user/1').send({}).expect(403);
      });

      it('DELETE /v1/user/:id returns 403', async () => {
        await request(httpServer).delete('/v1/user/1').expect(403);
      });

      it('POST /v1/user/activate/:id returns 403', async () => {
        await request(httpServer).post('/v1/user/activate/1').expect(403);
      });
    });

    // HEAD_OF_DEPARTMENT has READ_USER and GET_MAN_POWER but NOT MANIPULATE_USER
    describe('HEAD_OF_DEPARTMENT', () => {
      beforeEach(() => {
        activeTestUser.value = HEAD_OF_DEPARTMENT_USER;
      });

      it('GET /v1/user returns 200', async () => {
        activeTestUser.value = HEAD_OF_DEPARTMENT_USER;
        const res = await request(httpServer).get('/v1/user').expect(200);
        expect(res.body).toMatchObject({
          rows: expect.any(Array),
          count: expect.any(Number),
        });
      });

      it('PUT /v1/user/:id returns 403', async () => {
        await request(httpServer).put('/v1/user/1').send({}).expect(403);
      });
    });
  });

  // ─── CRUD (PLATFORM_ADMINISTRATOR) ──────────────────────────────────────────

  describe('CRUD (PLATFORM_ADMINISTRATOR)', () => {
    // GET /v1/user/me
    describe('GET /v1/user/me', () => {
      it('returns 200 for authenticated user', async () => {
        // getUserWithNestedAssignments returns an array (findAll by userId).
        // Without role assignments, the result may be an empty array — the
        // important thing is that the authenticated endpoint returns 200, not 401.
        const res = await request(httpServer).get('/v1/user/me').expect(200);
        expect(Array.isArray(res.body)).toBe(true);
      });
    });

    // GET /v1/user
    describe('GET /v1/user', () => {
      it('returns an empty-ish result when only seeded users exist', async () => {
        const res = await request(httpServer).get('/v1/user').expect(200);
        expect(res.body).toMatchObject({
          rows: expect.any(Array),
          count: expect.any(Number),
        });
        expect(res.body.count).toBeGreaterThanOrEqual(1);
      });

      it('returns 400 for invalid page param (below minimum)', async () => {
        await request(httpServer).get('/v1/user?page=0').expect(400);
      });
    });

    // GET /v1/user/manpower
    describe('GET /v1/user/manpower', () => {
      it('returns paginated manpower list', async () => {
        const res = await request(httpServer)
          .get('/v1/user/manpower')
          .expect(200);
        expect(res.body).toMatchObject({
          rows: expect.any(Array),
          count: expect.any(Number),
        });
      });
    });

    // POST /v1/user
    describe('POST /v1/user', () => {
      it('creates a user assigned to a cluster and returns the user with id', async () => {
        const { id: clusterId } = await createCluster();
        const payload = makeUserPayload(clusterId);

        const res = await request(httpServer)
          .post('/v1/user')
          .send(payload)
          .expect(201);

        expect(res.body).toMatchObject({
          id: expect.any(Number),
          email: payload.email,
          firstName: payload.firstName,
          lastName: payload.lastName,
        });
      });

      it('returns 400 when email already exists', async () => {
        const { id: clusterId } = await createCluster();
        const payload = makeUserPayload(clusterId);

        await request(httpServer).post('/v1/user').send(payload).expect(201);

        await request(httpServer)
          .post('/v1/user')
          .send({ ...payload, employeeId: 'UNIQUE-99' })
          .expect(400);
      });

      it('returns 400 when employeeId already exists', async () => {
        const { id: clusterId } = await createCluster();
        const payload = makeUserPayload(clusterId);

        await request(httpServer).post('/v1/user').send(payload).expect(201);

        const suffix = Math.random().toString(36).slice(2, 7);
        await request(httpServer)
          .post('/v1/user')
          .send({ ...payload, email: `unique-${suffix}@test.com` })
          .expect(400);
      });

      it('returns 400 when required fields are missing', async () => {
        await request(httpServer).post('/v1/user').send({}).expect(400);
      });

      it('returns 400 when assignment entity does not exist', async () => {
        const payload = makeUserPayload(99999);
        await request(httpServer).post('/v1/user').send(payload).expect(400);
      });
    });

    // PUT /v1/user/:id
    describe('PUT /v1/user/:id', () => {
      it('returns 400 when trying to update self', async () => {
        await request(httpServer)
          .put(`/v1/user/${PLATFORM_ADMIN_USER.id}`)
          .send({
            firstName: 'Updated',
            roles: [ERole.PLATFORM_ADMINISTRATOR],
          })
          .expect(400);
      });

      it('updates another user successfully', async () => {
        const { id: clusterId } = await createCluster();
        const { id: newUserId } = await createUser(clusterId);

        await request(httpServer)
          .put(`/v1/user/${newUserId}`)
          .send({
            firstName: 'UpdatedFirst',
            roles: [ERole.PLATFORM_ADMINISTRATOR],
            assignmentId: clusterId,
            assignment: EUserAssignment.CLUSTER,
            jobTitleId: 1,
          })
          .expect(200);
      });
    });

    // DELETE /v1/user/:id
    describe('DELETE /v1/user/:id', () => {
      it('returns 400 when trying to deactivate self', async () => {
        await request(httpServer)
          .delete(`/v1/user/${PLATFORM_ADMIN_USER.id}`)
          .expect(400);
      });

      it('deactivates another user', async () => {
        const { id: clusterId } = await createCluster();
        const { id: newUserId } = await createUser(clusterId);

        await request(httpServer).delete(`/v1/user/${newUserId}`).expect(200);
      });
    });

    // POST /v1/user/activate/:id
    describe('POST /v1/user/activate/:id', () => {
      it('returns 400 when trying to activate self', async () => {
        await request(httpServer)
          .post(`/v1/user/activate/${PLATFORM_ADMIN_USER.id}`)
          .expect(400);
      });

      it('activates a deactivated user', async () => {
        const { id: clusterId } = await createCluster();
        const { id: newUserId } = await createUser(clusterId);

        // Deactivate first
        await request(httpServer).delete(`/v1/user/${newUserId}`).expect(200);

        // Then activate
        const res = await request(httpServer)
          .post(`/v1/user/activate/${newUserId}`)
          .expect(201);

        expect(res.body).toMatchObject({ id: newUserId });
      });
    });

    // POST /v1/user/logout
    describe('POST /v1/user/logout', () => {
      it('logs out the current user and returns 201', async () => {
        await request(httpServer).post('/v1/user/logout').expect(201);
      });
    });
  });
});
