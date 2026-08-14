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

/**
 * How long a `TRUNCATE` waits for its table locks before giving up. Short on
 * purpose: nothing should be holding these locks between tests, so waiting is
 * always a bug worth surfacing rather than absorbing.
 */
const TRUNCATE_LOCK_TIMEOUT_MS = 5000;
const TRUNCATE_ATTEMPTS = 2;
const TRUNCATE_RETRY_DELAY_MS = 250;

/** Postgres raises SQLSTATE 55P03 (`lock_not_available`) when lock_timeout fires. */
function isLockTimeout(error: unknown): boolean {
  const code =
    (error as { parent?: { code?: string }; original?: { code?: string } })
      ?.parent?.code ??
    (error as { original?: { code?: string } })?.original?.code;
  return code === '55P03';
}

/**
 * Best-effort diagnostic: who is holding locks on the test database. Turns an
 * opaque "the suite hung" into a named culprit.
 */
async function describeBlockingSessions(sequelize: Sequelize): Promise<string> {
  try {
    const [rows] = await sequelize.query(
      `SELECT pid, state, wait_event_type, left(query, 200) AS query
         FROM pg_stat_activity
        WHERE datname = current_database()
          AND pid <> pg_backend_pid()`,
      { raw: true },
    );
    const sessions = rows as Array<Record<string, unknown>>;
    if (!sessions.length) {
      return 'No other sessions were connected when the lock timed out.';
    }
    return `Other sessions on the test database:\n${sessions
      .map((s) => `  pid=${s.pid} state=${s.state} query=${s.query}`)
      .join('\n')}`;
  } catch {
    return '(could not read pg_stat_activity for diagnostics)';
  }
}

/** Warn when a between-test teardown gets slow enough to threaten the next test. */
const CLEAN_ALL_WARN_MS = 3000;

/** Redis teardown must never outlast this — see `cleanRedis`. */
const REDIS_CLEAN_TIMEOUT_MS = 3000;

/**
 * One Redis client per Jest worker instead of one per `afterEach`.
 *
 * Not explicitly closed: the e2e config runs with `forceExit`, so the process is
 * torn down at the end of the run regardless, and `retryStrategy: () => null`
 * stops the client from keeping the loop alive on its own.
 */
let sharedRedisClient: Redis | null = null;

async function getReadySharedRedisClient(): Promise<Redis> {
  if (sharedRedisClient?.status === 'ready') {
    return sharedRedisClient;
  }

  // Anything not 'ready' is unusable: `retryStrategy` is disabled, so a dropped
  // socket never heals on its own. Replace it.
  if (sharedRedisClient) {
    resetSharedRedisClient();
  }

  const client = new Redis(
    parseInt(process.env.REDIS_PORT ?? '6381', 10),
    process.env.REDIS_HOST ?? 'localhost',
    {
      // `lazyConnect` + an explicit `connect()` below: with `enableOfflineQueue`
      // off, issuing a command before the socket is up fails with
      // "Stream isn't writeable" instead of waiting.
      lazyConnect: true,
      enableOfflineQueue: false,
      maxRetriesPerRequest: 1,
      connectTimeout: 2000,
      commandTimeout: 2000,
      retryStrategy: () => null,
    },
  );
  // Without a listener ioredis escalates connection errors to unhandled.
  client.on('error', () => {});

  sharedRedisClient = client;
  await withTimeout(client.connect(), REDIS_CLEAN_TIMEOUT_MS, 'redis connect');

  return client;
}

function resetSharedRedisClient(): void {
  const client = sharedRedisClient;
  sharedRedisClient = null;
  client?.disconnect();
}

/** Rejects instead of hanging forever, so one stuck call can't stall teardown. */
async function withTimeout<T>(
  work: Promise<T>,
  ms: number,
  label: string,
): Promise<T> {
  let timer: NodeJS.Timeout | undefined;
  try {
    return await Promise.race([
      work,
      new Promise<never>((_resolve, reject) => {
        timer = setTimeout(
          () => reject(new Error(`${label} exceeded ${ms}ms`)),
          ms,
        );
      }),
    ]);
  } finally {
    if (timer) {
      clearTimeout(timer);
    }
  }
}

export class DatabaseCleaner {
  constructor(private readonly app: INestApplication) {}

  /**
   * Truncates all Postgres tables (bypassing FK constraints), wipes all Mongo
   * collections, and flushes the Redis test DB in parallel.
   */
  async cleanAll(): Promise<void> {
    const started = Date.now();
    const timings: Record<string, number> = {};

    const timed = async (label: string, work: Promise<void>): Promise<void> => {
      const phaseStart = Date.now();
      try {
        await work;
      } finally {
        timings[label] = Date.now() - phaseStart;
      }
    };

    try {
      await Promise.all([
        timed('postgres', this.cleanPostgres()),
        timed('mongo', this.cleanMongo()),
        timed('redis', this.cleanRedis()),
      ]);
    } finally {
      // A slow teardown is the flake: it eats into the next test's timeout, so
      // say which phase was responsible instead of leaving an unexplained stall.
      const total = Date.now() - started;
      if (total > CLEAN_ALL_WARN_MS) {
        // eslint-disable-next-line no-console
        console.warn(
          `[database-cleaner] cleanAll took ${total}ms ` +
            `(${Object.entries(timings)
              .map(([phase, ms]) => `${phase}=${ms}ms`)
              .join(' ')})`,
        );
      }
    }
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

    const quotedTables = tables.map((table) => `"${table}"`).join(', ');

    for (let attempt = 1; attempt <= TRUNCATE_ATTEMPTS; attempt++) {
      try {
        await this.truncateAll(sequelize, quotedTables);
        return;
      } catch (error) {
        const isLastAttempt = attempt === TRUNCATE_ATTEMPTS;

        if (!isLockTimeout(error) || isLastAttempt) {
          if (isLockTimeout(error)) {
            throw new Error(
              `[database-cleaner] TRUNCATE blocked on a table lock for ` +
                `>${TRUNCATE_LOCK_TIMEOUT_MS}ms across ${TRUNCATE_ATTEMPTS} attempts. ` +
                `Something still holds a lock on the test database — usually an ` +
                `app from a previous spec that has not finished closing, or an ` +
                `unawaited query still in flight.\n` +
                (await describeBlockingSessions(sequelize)),
            );
          }
          throw error;
        }

        // Transient holder — let it drain and retry.
        await new Promise((resolve) =>
          setTimeout(resolve, TRUNCATE_RETRY_DELAY_MS),
        );
      }
    }
  }

  /**
   * Truncates every table in **one** statement.
   *
   * Previously this looped one `TRUNCATE` per table inside a transaction, which
   * meant ~62 statements per `afterEach` (≈28k per full run), each taking an
   * `ACCESS EXCLUSIVE` lock that was then held until commit. Acquiring locks
   * incrementally like that blocks — and can deadlock — against anything else
   * touching those tables, and with no `lock_timeout` a blocked cleaner simply
   * waited until Jest's test timeout. That surfaced as an unexplained
   * multi-minute stall in whichever spec happened to be running.
   *
   * A single multi-table `TRUNCATE` takes every lock atomically (so it cannot
   * deadlock against a concurrent cleaner holding a subset) and is one round
   * trip instead of 62.
   */
  private async truncateAll(
    sequelize: Sequelize,
    quotedTables: string,
  ): Promise<void> {
    await sequelize.transaction(async (t) => {
      // Fail fast rather than queueing behind a lock holder for minutes.
      await sequelize.query(
        `SET LOCAL lock_timeout = '${TRUNCATE_LOCK_TIMEOUT_MS}ms'`,
        { transaction: t },
      );

      // SET LOCAL, not SET: it reverts on commit/rollback, so a failed truncate
      // can't leave `replica` behind on a pooled connection.
      await sequelize.query(`SET LOCAL session_replication_role = replica`, {
        transaction: t,
      });

      await sequelize.query(
        `TRUNCATE TABLE ${quotedTables} RESTART IDENTITY CASCADE`,
        { transaction: t },
      );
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

  /**
   * Flushes the Redis test DB through a **shared** client, hard-bounded in time.
   *
   * This used to open a fresh ioredis connection on every `afterEach` — ~448
   * connect/quit cycles per full run — with no `connectTimeout`, no
   * `commandTimeout`, and both `connect()` and `quit()` awaited. A single
   * half-open socket was therefore enough to hang `cleanAll` (these run inside a
   * `Promise.all`), which hangs the `afterEach`, which makes the *next* test hit
   * its 30s timeout, which cascades through the rest of the spec. That matched
   * the observed flake exactly: one suite failing wholesale on timeouts while
   * Postgres sat idle with no connections.
   *
   * Redis is not critical to most specs, so this can never be allowed to block
   * teardown: every path is bounded and failures are swallowed (but reported).
   */
  private async cleanRedis(): Promise<void> {
    try {
      const client = await getReadySharedRedisClient();
      await withTimeout(
        client.flushdb(),
        REDIS_CLEAN_TIMEOUT_MS,
        'redis flushdb',
      );
    } catch (error) {
      // Drop the shared client so the next test reconnects rather than reusing a
      // socket we already know is unhealthy.
      resetSharedRedisClient();
      // eslint-disable-next-line no-console
      console.warn(
        `[database-cleaner] Redis flush skipped: ${(error as Error).message}`,
      );
    }
  }
}
