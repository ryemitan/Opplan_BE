import { INestApplication } from '@nestjs/common';
import { getConnectionToken } from '@nestjs/mongoose';
import { Sequelize } from 'sequelize-typescript';
import Redis from 'ioredis';

// Tables whose rows must survive across test runs.
// These are either framework/extension tables or reference data seeded once
// by migrations that should never be wiped between individual tests.
const PRESERVED_TABLES = new Set([
  'SequelizeMeta',
  'spatial_ref_sys', // PostGIS extension table
  'target_type', // Reference data seeded by migration (5 rows: date, currency, number, percentage, text)
  'assessment_level', // Reference data seeded by migration (7 rows: OP tiers 1-4, objective tiers 5-7)
  'tier', // Reference data seeded by migration (AOP-1234: 4 tiers — Tier 1/2/2.5/3)
  'tier_organizational_level', // Reference data seeded by migration (AOP-1234: tier → org-level mapping)
  'work_program', // Reference data seeded by migration (12+ rows required by operation-plan creation)
  'work_entity_type', // INITIATIVE / PROGRAMME / PROJECT / KEY-ACTIVITY ids 1–4 (work-entity FK)
]);

export class DatabaseCleaner {
  constructor(private readonly app: INestApplication) {}

  /**
   * Truncates all Postgres tables (bypassing FK constraints), wipes all Mongo
   * collections, and flushes the Redis test DB in parallel.
   */
  async cleanAll(): Promise<void> {
    await Promise.all([
      this.cleanPostgres(),
      this.cleanMongo(),
      this.cleanRedis(),
    ]);
  }

  // ─── Postgres ─────────────────────────────────────────────────────────────

  private async cleanPostgres(): Promise<void> {
    const sequelize: Sequelize = this.app.get(Sequelize);

    // Discover all user-created tables
    const tables: string[] = await sequelize
      .query(`SELECT tablename FROM pg_tables WHERE schemaname = 'public'`, {
        plain: false,
        raw: true,
      })
      .then(([rows]) =>
        (rows as any[])
          .map((r) => r.tablename)
          .filter((t) => !PRESERVED_TABLES.has(t)),
      );

    if (tables.length === 0) return;

    // Disable FK checks, truncate everything, re-enable
    await sequelize.transaction(async (t) => {
      await sequelize.query(`SET session_replication_role = replica`, {
        transaction: t,
      });

      for (const table of tables) {
        await sequelize.query(
          `TRUNCATE TABLE "${table}" RESTART IDENTITY CASCADE`,
          { transaction: t },
        );
      }

      await sequelize.query(`SET session_replication_role = DEFAULT`, {
        transaction: t,
      });
    });
  }

  // ─── MongoDB ──────────────────────────────────────────────────────────────

  private async cleanMongo(): Promise<void> {
    let connection: any;
    try {
      connection = this.app.get(getConnectionToken());
    } catch {
      // Mongoose not wired up — skip
      return;
    }

    const db = connection.db;
    if (!db) return;

    const collections = await db.listCollections().toArray();
    await Promise.all(
      collections
        .filter((col: any) => !col.name.startsWith('system.'))
        .map((col: any) => db.collection(col.name).deleteMany({})),
    );
  }

  // ─── Redis ────────────────────────────────────────────────────────────────

  private async cleanRedis(): Promise<void> {
    // Port matches the isolated test container defined in docker-compose.test.yml
    const host = process.env.REDIS_HOST ?? 'localhost';
    const port = parseInt(process.env.REDIS_PORT ?? '6381', 10);

    const client = new Redis(port, host, {
      lazyConnect: true,
      enableOfflineQueue: false,
      maxRetriesPerRequest: 1,
    });

    try {
      await client.connect();
      await client.flushdb();
    } catch {
      // Redis is not critical for every test suite — swallow silently
    } finally {
      await client.quit().catch(() => {});
    }
  }
}
