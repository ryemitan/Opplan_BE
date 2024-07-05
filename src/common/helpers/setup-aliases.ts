import * as modulesAlias from 'module-alias';
import * as path from 'path';
import * as fs from 'fs';
import * as process from 'process';

const isTypeScript = __filename.endsWith('ts');
const tsconfig = JSON.parse(
  fs.readFileSync(path.join(process.cwd(), 'tsconfig.json'), 'utf-8'),
);

Object.entries(tsconfig.compilerOptions.paths).forEach(
  ([moduleNameWithBlob, paths]: [string, string[]]) => {
    const [moduleName] = moduleNameWithBlob.split('/');

    paths.forEach((modulePathWithBlob) => {
      const [modulePath] = modulePathWithBlob.split('/');

      if (isTypeScript) {
        modulesAlias.addAlias(moduleName, path.resolve(`./src/${modulePath}`));
      } else {
        modulesAlias.addAlias(moduleName, path.resolve(`./dist/${modulePath}`));
      }
    });
  },
);
