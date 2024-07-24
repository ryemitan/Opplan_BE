import * as fs from 'fs';
import * as path from 'path';
import * as process from 'process';
import * as childProcess from 'child_process';

async function spawnCommand(command: string, args: string[]) {
  await new Promise((resolve, reject) => {
    const cmdProcess = childProcess.spawn(command, args, {
      cwd: __dirname,
      shell: true,
      stdio: 'inherit',
    });

    cmdProcess.on('error', reject);
    cmdProcess.on('exit', resolve);
  });
}

(async () => {
  const configPath = path.resolve(process.cwd(), 'config.local.json');
  const caCertPath = path.resolve(process.cwd(), 'global-bundle.pem');

  const file = fs.readFileSync(configPath, 'utf-8');
  const config = JSON.parse(file);

  console.log('CertExists', fs.existsSync(caCertPath));

  await spawnCommand(
    `sequelize db:migrate --url "postgres://postgres:4jValvxNHYumXrJY@develop-op-plan-api.cea74fxm0dkc.eu-west-1.rds.amazonaws.com:5432/opplan"`,
    [],
  );
})();
