/**
 * User fixtures for e2e tests.
 *
 * These objects are injected directly into `req.user` by the OktaAuthGuard
 * mock — they do NOT need to exist in the database unless the endpoint under
 * test performs a DB lookup by user id or email.
 *
 * The CASL ability factory reads `user.roles` from this object, so role-based
 * permission checks work purely in-memory.
 *
 * Usage:
 *   import { activeTestUser } from '../app-test.factory';
 *   import { MANAGING_DIRECTOR_USER } from '../fixtures/user.fixtures';
 *
 *   activeTestUser.value = MANAGING_DIRECTOR_USER;
 *   await request(httpServer).get('/v1/cluster').expect(403);
 */

export const PLATFORM_ADMIN_USER = {
  id: 1,
  email: 'platform-admin@test.com',
  firstName: 'Platform',
  lastName: 'Admin',
  isActive: true,
  roles: [
    {
      role: 'platform_administrator',
      roleAssignments: [],
    },
  ],
};

/**
 * A user with the MANAGING_DIRECTOR role.
 * - Has VIEW_DIVISION permission (can GET division endpoints)
 * - Does NOT have MANIPULATE_DIVISION permission (403 on POST/PUT/DELETE)
 * - Does NOT have MANIPULATE_CLUSTER permission (403 on all cluster endpoints)
 */
export const MANAGING_DIRECTOR_USER = {
  id: 2,
  email: 'managing-director@test.com',
  firstName: 'Managing',
  lastName: 'Director',
  isActive: true,
  roles: [
    {
      role: 'managing_director',
      roleAssignments: [],
    },
  ],
};

/**
 * A user with the HEAD_OF_DEPARTMENT_OR_MANAGEMENT_UNIT role.
 * - Has VIEW_DEPARTMENT permission (can GET department endpoints)
 * - Does NOT have MANIPULATE_DEPARTMENT permission (403 on POST/PUT/DELETE)
 * - Does NOT have VIEW_DIVISION or MANIPULATE_DIVISION permission
 * Semantically this is the "department owner" role — use it in department
 * tests to verify the read/write permission split, and in future operation
 * plan tests to represent a user assigned to a specific department entity.
 */
export const HEAD_OF_DEPARTMENT_USER = {
  id: 4,
  email: 'head-of-dept@test.com',
  firstName: 'Head',
  lastName: 'OfDept',
  isActive: true,
  roles: [
    {
      role: 'head_of_department_or_management_unit',
      roleAssignments: [],
    },
  ],
};

/**
 * A user with the STANDARD_USER role.
 * This role has no VIEW_DIVISION, MANIPULATE_DIVISION, MANIPULATE_CLUSTER, or
 * VIEW_FAQ permissions, making it useful for asserting blanket 403 responses
 * on guarded endpoints.
 */
export const STANDARD_USER_FIXTURE = {
  id: 3,
  email: 'standard-user@test.com',
  firstName: 'Standard',
  lastName: 'User',
  isActive: true,
  roles: [
    {
      role: 'standard_user',
      roleAssignments: [],
    },
  ],
};
