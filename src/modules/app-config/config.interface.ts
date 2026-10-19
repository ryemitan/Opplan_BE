export interface Config {
  app: AppConfig;
  seqLogger: SeqLoggerConfig;
  mongoDatabase: MongoDatabaseConfig;
  postgresDatabase: PostgresDatabaseConfig;
  okta: OktaConfig;
  aws: AWSConfig;
  mailing: MailingConfig;
  redisConfig: RedisConfig;
}

export interface AppConfig {
  port: number;
  name: string;
  env: string;
  logging: boolean;
  apiUrl: string;
  clientUrl?: string;
}

export interface SeqLoggerConfig {
  apiKey: string;
  serverUrl: string;
  apiUrl: string;
  serviceName?: string;
  applicationName?: string;
}

export interface MongoDatabaseConfig {
  name: string;
  host: string;
  port: number;
}

export interface PostgresDatabaseConfig {
  name: string;
  username: string;
  password: string;
  host: string;
  port: number;
  logging: boolean;
}

export interface OktaConfig {
  issuer: string;
  clientId: string;
  audience: string;
}

export interface S3Config {
  opPlanBucketName: string;
  usersBulkUploadTemplateBucketName: string;
  usersBulkUploadTemplateFileName: string;
}

export interface AWSConfig {
  s3: S3Config;
  ses: SESConfig;
}

export interface SESConfig {
  senderEmail: string;
}

export interface MailingConfig {
  smtp: SMTPConfig;
}

export interface SMTPConfig {
  server: string;
  port: number;
  username: string;
  password: string;
  senderEmail: string;
}

export interface SupersetConfig {
  url: string;
  apiToken: string;
  password: string;
  provider: string;
}

export interface RedisConfig {
  host: string;
  port: number;
  passwordTLS: string;
  tlsEnabled: boolean;
}

export interface GeneralSettingsConfig {
  opYears: {
    earliest: number;
    window: number;
  };
}
