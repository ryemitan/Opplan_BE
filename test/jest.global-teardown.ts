/* eslint-disable no-console */
import { execSync } from 'child_process';
import * as path from 'path';

const PROJECT_ROOT = path.resolve(__dirname, '..');

function run(cmd: string): void {
  execSync(cmd, {
    cwd: PROJECT_ROOT,
    stdio: 'inherit',
    env: { ...process.env, NODE_ENV: 'test' },
  });
}

export default async function globalTeardown(): Promise<void> {
  console.log('\n[e2e global-teardown] Shutting down test infrastructure...');

  try {
    run('bash scripts/test-db.sh stop');
    console.log('[e2e global-teardown] Test infrastructure stopped.\n');
  } catch (err) {
    console.error(
      '[e2e global-teardown] Normal stop failed, running cleanup...',
      err,
    );
    try {
      run('bash scripts/test-db.sh cleanup');
    } catch (cleanupErr) {
      console.error('[e2e global-teardown] Cleanup also failed:', cleanupErr);
    }
  }
}
