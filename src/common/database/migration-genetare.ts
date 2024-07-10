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
  const migrationNameIndex = process.argv.findIndex((arg) => arg === '--name');
  const migrationName = process.argv[migrationNameIndex + 1] as string;

  await spawnCommand(
    `sequelize migration:generate --name ${migrationName} --migrations-path "migrations"`,
    [],
  );
})();
