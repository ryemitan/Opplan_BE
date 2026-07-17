import * as fs from 'fs';
import * as path from 'path';
import * as process from 'process';
import {
  SecretsManagerClient,
  GetSecretValueCommand,
} from '@aws-sdk/client-secrets-manager';
// import { configValidationSchema } from '@modules/app-config/validation';
import { ENodeEnv } from '@common/enums/node-env.enum';
import { Config } from '@modules/app-config/config.interface';
import { Logger } from '@nestjs/common';

const client = new SecretsManagerClient({
  region: process.env.AWS_REGION || 'eu-west-1',
});

const logger = new Logger('loadLocalConfig');

const loadLocalConfig = (pathToConfig: string): Config => {
  if (!fs.existsSync(pathToConfig)) {
    throw new Error(`${pathToConfig} file was not found`);
  }

  let parsedConfig: any;
  try {
    logger.log('LOADING_CONFIG_STARTED', {
      env: process.env.NODE_ENV,
    });

    const configFile = fs.readFileSync(pathToConfig, 'utf8');
    parsedConfig = JSON.parse(configFile);
  } catch (error) {
    logger.log('LOADING_CONFIG_ERROR', {
      env: process.env.NODE_ENV,
      error,
    });
    throw new Error('Could not parse config file to json');
  }
  //
  // const { error } = configValidationSchema.validate(parsedConfig, {
  //   abortEarly: false,
  //   allowUnknown: false,
  // });
  //
  // if (error) {
  //   throw new Error(error.message);
  // }

  return parsedConfig;
};

const loadAwsSecrets = async (): Promise<Config> => {
  try {
    const command = new GetSecretValueCommand({
      SecretId: process.env.AWS_SECRET_MANAGER_NAME,
    });
    const { SecretString } = await client.send(command);
    return JSON.parse(SecretString);
  } catch (error) {
    logger.log('LOADING_AWS_CONFIG_ERROR', {
      env: process.env.NODE_ENV,
      error,
    });
    throw new Error(`Failed to retrieve secrets ${error.message}`);
  }
};

export const loadConfig = async (): Promise<Config> => {
  if (
    [
      ENodeEnv.PRODUCTION,
      ENodeEnv.DEVELOP,
      ENodeEnv.STAGING,
      ENodeEnv.TESTING,
    ].includes(process.env.NODE_ENV as ENodeEnv)
  ) {
    logger.log('AWS_LOADING_CONFIG_STARTED', {
      env: process.env.NODE_ENV,
    });
    const awsSecrets = await loadAwsSecrets();
    // const { error } = configValidationSchema.validate(
    //   Object.assign({}, ...Object.values(awsSecrets)),
    //   {
    //     abortEarly: false,
    //     allowUnknown: false,
    //   },
    // );
    //
    // if (error) {
    //   throw new Error(error.message);
    // }

    return awsSecrets;
  } else if (process.env.NODE_ENV === 'test') {
    logger.log('TEST_LOADING_CONFIG_STARTED', {
      env: process.env.NODE_ENV,
    });
    return loadLocalConfig(path.join(process.cwd(), '/config.test.json'));
  } else {
    logger.log('LOCAL_LOADING_CONFIG_STARTED', {
      env: process.env.NODE_ENV,
    });
    return loadLocalConfig(path.join(process.cwd(), '/config.local.json'));
  }
};

export const loadConfigMigration = async (): Promise<Config> => {
  if (
    [
      ENodeEnv.PRODUCTION,
      ENodeEnv.DEVELOP,
      ENodeEnv.STAGING,
      ENodeEnv.TESTING,
    ].includes(process.env.NODE_ENV as ENodeEnv)
  ) {
    return await loadAwsSecrets();
  } else if (process.env.NODE_ENV === 'test') {
    // Mirror loadConfig: the e2e harness runs migrations with NODE_ENV=test
    // and expects config.test.json. Resolve from __dirname (not cwd) — the
    // sequelize-cli migration process runs with cwd at src/common/database.
    return await loadLocalConfig(
      path.join(__dirname, '../../../config.test.json'),
    );
  } else {
    return await loadLocalConfig(
      path.join(__dirname, '../../../config.local.json'),
    );
  }
};
