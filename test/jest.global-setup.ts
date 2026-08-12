/* eslint-disable no-console */
import { execSync } from 'child_process';
import * as path from 'path';

const PROJECT_ROOT = path.resolve(__dirname, '..');

function run(cmd: string, opts: { stdio?: any } = {}): void {
  execSync(cmd, {
    cwd: PROJECT_ROOT,
    stdio: opts.stdio ?? 'inherit',
    env: { ...process.env, NODE_ENV: 'test' },
  });
}

export default async function globalSetup(): Promise<void> {
  process.env.NODE_ENV = 'test';

  console.log('\n[e2e global-setup] Starting test infrastructure...');

  try {
    run('bash scripts/test-db.sh start');
  } catch (err) {
    console.error('[e2e global-setup] Failed to start test containers:', err);
    try {
      run('bash scripts/test-db.sh stop');
    } catch {
      // best-effort cleanup
    }
    process.exit(1);
  }

  // No sleep here on purpose. This used to be a fixed 2s pause covering the
  // window where the in-container health check (psql SELECT 1) passes while the
  // published port still drops connections — PostGIS finishing its extension
  // init, or Postgres cycling the temporary server `initdb` runs on a fresh
  // volume. 2s was not always enough: `migrate:up` still died with
  // `read ECONNRESET`, reproducibly, on a clean volume.
  //
  // `scripts/test-db.sh start` now polls a real client handshake from the host
  // (see `wait_for_postgres`) before returning, so readiness is deterministic
  // rather than timed.
  console.log('[e2e global-setup] Running database migrations...');

  try {
    run('NODE_ENV=test npm run migrate:up');
  } catch (err) {
    console.error('[e2e global-setup] Migrations failed:', err);
    try {
      run('bash scripts/test-db.sh stop');
    } catch {
      // best-effort cleanup
    }
    process.exit(1);
  }

  console.log('[e2e global-setup] Test environment is ready.\n');
}
