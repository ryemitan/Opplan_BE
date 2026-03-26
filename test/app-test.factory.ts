import { Test, TestingModule } from '@nestjs/testing';
import { AppModule } from '@modules/app.module';
import {
  INestApplication,
  ValidationPipe,
  VersioningType,
} from '@nestjs/common';
import { NestExpressApplication } from '@nestjs/platform-express';
import * as bodyParser from 'body-parser';
import * as qs from 'qs';
import { AllExceptionsFilter } from '@common/exception-filters/app.exception-filter';
import { OktaAuthGuard } from '@common/guards/okta-auth.guard';
import { CheckPermissionGuard } from '@common/decorators/permission.decorator';
import { DatabaseCleaner } from './database-cleaner';
import { MAX_JSON_PAYLOAD_SIZE_MB } from '@common/constanst/constants';

/**
 * A minimal user object that the CASL ability factory recognises as a
 * PLATFORM_ADMINISTRATOR — enough to pass every permission check in tests.
 * Override per-test by writing to `request.user` in your guard mock if needed.
 */
export const TEST_USER = {
  id: 1,
  email: 'e2e-test@test.com',
  firstName: 'E2E',
  lastName: 'Test',
  isActive: true,
  roles: [
    {
      role: 'PLATFORM_ADMINISTRATOR',
      roleAssignments: [],
    },
  ],
};

/**
 * Bootstraps the full NestJS application with the same global configuration
 * as `main.ts`, but with auth guards replaced by mocks so tests can call any
 * endpoint without a real Okta token.
 *
 * The caller is responsible for calling `await app.init()` and
 * `await app.close()`.
 */
export async function createTestApp(): Promise<INestApplication> {
  const moduleFixture: TestingModule = await Test.createTestingModule({
    imports: [AppModule],
  })
    .overrideGuard(OktaAuthGuard)
    .useValue({
      canActivate: (context: any) => {
        const req = context.switchToHttp().getRequest();
        req.user = TEST_USER;
        return true;
      },
    })
    .overrideGuard(CheckPermissionGuard)
    .useValue({
      canActivate: () => true,
    })
    .compile();

  const app = moduleFixture.createNestApplication<NestExpressApplication>();

  // ── Mirror main.ts bootstrap exactly ────────────────────────────────────
  app.set('query parser', (str: string) =>
    qs.parse(str, { allowPrototypes: true, arrayLimit: 1000 }),
  );

  app.enableVersioning({ type: VersioningType.URI, defaultVersion: '1' });

  app.useGlobalPipes(
    new ValidationPipe({
      transform: true,
      whitelist: true,
      forbidNonWhitelisted: true,
    }),
  );

  app.useGlobalFilters(new AllExceptionsFilter());

  app.enableCors({
    exposedHeaders: ['X-Previous-Session-Terminated'],
  });

  app.use(bodyParser.json({ limit: MAX_JSON_PAYLOAD_SIZE_MB }));
  app.use(
    bodyParser.urlencoded({ limit: MAX_JSON_PAYLOAD_SIZE_MB, extended: true }),
  );
  // ────────────────────────────────────────────────────────────────────────

  return app;
}

/**
 * Truncates all application tables in Postgres, drops all Mongo documents,
 * and flushes the Redis test DB. Call this in `afterEach` or `afterAll` to
 * keep test suites isolated.
 */
export async function cleanTestDatabase(app: INestApplication): Promise<void> {
  const cleaner = new DatabaseCleaner(app);
  await cleaner.cleanAll();
}
