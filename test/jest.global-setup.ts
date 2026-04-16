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

  // Brief pause after the health check passes to let PostGIS finish its
  // internal extension-initialization scripts. The in-container health check
  // (psql SELECT 1) can succeed while the external port is still briefly
  // dropping connections during that final init window.
  await new Promise((resolve) => setTimeout(resolve, 2000));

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
