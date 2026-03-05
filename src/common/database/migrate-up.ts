import * as path from 'path';
import * as process from 'process';
import * as childProcess from 'child_process';
import { loadConfig } from '../../modules/app-config/configuration-loader';

async function spawnCommand(command: string, args: string[]) {
  await new Promise((resolve, reject) => {
    const cmdProcess = childProcess.spawn(command, args, {
      cwd: __dirname,
      shell: true,
      stdio: 'inherit',
      env: {
        ...process.env,
        NODE_OPTIONS: [
          process.env.NODE_OPTIONS ?? '',
          '--require ts-node/register',
          '--require tsconfig-paths/register',
        ]
          .join(' ')
          .trim(),
      },
    });

    cmdProcess.on('error', reject);
    cmdProcess.on('exit', resolve);
  });
}

(async () => {
  const caCertPath = path.resolve(process.cwd(), 'global-bundle.pem');
  const config = await loadConfig();
  const sequelizePath = '../../../node_modules/.bin/sequelize';

  await spawnCommand(
    `${sequelizePath} db:migrate --url "postgres://${config.postgresDatabase.username}:${config.postgresDatabase.password}@${config.postgresDatabase.host}:${config.postgresDatabase.port}/${config.postgresDatabase.name}?sslmode=require&sslrootcert=${caCertPath}"`,
    [],
  );
})();
