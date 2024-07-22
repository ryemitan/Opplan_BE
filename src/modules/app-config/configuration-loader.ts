import * as fs from 'fs';
import * as path from 'path';
import * as process from 'process';
import { configValidationSchema } from '@modules/app-config/validation';

export default () => {
  console.log('process.cwd()', process.cwd());
  const pathToConfig = path.join(process.cwd(), '/config.local.json');
  console.log('pathToConfig', pathToConfig);

  if (!fs.existsSync(pathToConfig)) {
    throw new Error(`${pathToConfig} file was not found`);
  }

  let parsedConfig: any;
  try {
    const configFile = fs.readFileSync(pathToConfig, 'utf8');
    parsedConfig = JSON.parse(configFile);
  } catch (error) {
    throw new Error('Could not parse config file to json');
  }

  const { error } = configValidationSchema.validate(parsedConfig, {
    abortEarly: false,
    allowUnknown: false,
  });

  if (error) {
    throw new Error(error.message);
  }

  return parsedConfig;
};
