import { INestApplication } from '@nestjs/common';
import { getModelToken } from '@nestjs/sequelize';
import { JobTitle } from '@common/database/models/job-title.model';
import { User } from '@common/database/models/user.model';
import { UserRole } from '@common/database/models/user-role.model';
import { Sequelize } from 'sequelize-typescript';
import {
  HEAD_OF_DEPARTMENT_USER,
  MANAGING_DIRECTOR_USER,
  PLATFORM_ADMIN_USER,
  STANDARD_USER_FIXTURE,
} from './user.fixtures';

/**
 * Seeds the standard set of test users into the Postgres test database.
 *
 * Each test user fixture in `user.fixtures.ts` gets a corresponding row in
 * `job_title`, `user`, and `user_role` so that both controller-level CASL
 * checks and service-level entity-ownership queries resolve correctly.
 *
 * The fixture user ids (1, 2) match what is inserted here, so
 * `activeTestUser.value.id` always refers to a real DB record.
 *
 * Call this in `beforeEach` alongside any other per-test seeding.
 * `cleanTestDatabase` (called in `afterEach`) removes all rows with
 * RESTART IDENTITY, so each test starts from a clean slate.
 */
export async function seedTestUsers(app: INestApplication): Promise<void> {
  const JobTitleModel = app.get<typeof JobTitle>(getModelToken(JobTitle));
  const UserModel = app.get<typeof User>(getModelToken(User));
  const UserRoleModel = app.get<typeof UserRole>(getModelToken(UserRole));

  // One shared job title record — all test users reference it
  await JobTitleModel.create({
    id: 1,
    shortName: 'TEST',
    fullName: 'Test Job Title',
  });

  await UserModel.create({
    id: PLATFORM_ADMIN_USER.id,
    firstName: PLATFORM_ADMIN_USER.firstName,
    lastName: PLATFORM_ADMIN_USER.lastName,
    email: PLATFORM_ADMIN_USER.email,
    isActive: true,
    employeeId: 'TEST-001',
    jobTitleId: 1,
    currentAuthTime: null,
  });
  await UserRoleModel.create({
    userId: PLATFORM_ADMIN_USER.id,
    role: PLATFORM_ADMIN_USER.roles[0].role,
  });

  await UserModel.create({
    id: MANAGING_DIRECTOR_USER.id,
    firstName: MANAGING_DIRECTOR_USER.firstName,
    lastName: MANAGING_DIRECTOR_USER.lastName,
    email: MANAGING_DIRECTOR_USER.email,
    isActive: true,
    employeeId: 'TEST-002',
    jobTitleId: 1,
    currentAuthTime: null,
  });
  await UserRoleModel.create({
    userId: MANAGING_DIRECTOR_USER.id,
    role: MANAGING_DIRECTOR_USER.roles[0].role,
  });

  await UserModel.create({
    id: STANDARD_USER_FIXTURE.id,
    firstName: STANDARD_USER_FIXTURE.firstName,
    lastName: STANDARD_USER_FIXTURE.lastName,
    email: STANDARD_USER_FIXTURE.email,
    isActive: true,
    employeeId: 'TEST-003',
    jobTitleId: 1,
    currentAuthTime: null,
  });
  await UserRoleModel.create({
    userId: STANDARD_USER_FIXTURE.id,
    role: STANDARD_USER_FIXTURE.roles[0].role,
  });

  await UserModel.create({
    id: HEAD_OF_DEPARTMENT_USER.id,
    firstName: HEAD_OF_DEPARTMENT_USER.firstName,
    lastName: HEAD_OF_DEPARTMENT_USER.lastName,
    email: HEAD_OF_DEPARTMENT_USER.email,
    isActive: true,
    employeeId: 'TEST-004',
    jobTitleId: 1,
    currentAuthTime: null,
  });
  await UserRoleModel.create({
    userId: HEAD_OF_DEPARTMENT_USER.id,
    role: HEAD_OF_DEPARTMENT_USER.roles[0].role,
  });

  // After inserting rows with explicit IDs, advance PostgreSQL sequences so
  // that subsequent auto-increment inserts don't collide with seeded IDs.
  const sequelize = app.get(Sequelize);
  await sequelize.query(
    `SELECT setval(pg_get_serial_sequence('"user"', 'id'), (SELECT MAX(id) FROM "user"))`,
  );
  await sequelize.query(
    `SELECT setval(pg_get_serial_sequence('"job_title"', 'id'), (SELECT MAX(id) FROM "job_title"))`,
  );
}
