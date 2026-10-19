import * as path from 'path';
import { IPostgresConfig } from '@common/interfaces/postgres-config.interface';
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ENodeEnv } from '@common/enums/node-env.enum';
import {
  GeneralSettingsConfig,
  RedisConfig,
  SESConfig,
  SMTPConfig,
  SupersetConfig,
} from '@modules/app-config/config.interface';

// Fallbacks so audit events always carry a Seq identity, even when the
// deployment secret omits the seqLogger keys (reads filter on serviceName).
const DEFAULT_SEQ_SERVICE_NAME = 'operation-plan-be';
const DEFAULT_SEQ_APPLICATION_NAME = 'Operation Plan';

@Injectable()
export class AppConfigService {
  constructor(private readonly configService: ConfigService) {}

  get appEnv(): ENodeEnv {
    return this.configService.get<ENodeEnv>('app.env');
  }

  get appName(): string {
    return this.configService.get<string>('app.name');
  }

  get clientUrl(): string {
    return this.configService.get<string>('app.clientUrl');
  }

  get seqApiKey(): string {
    return this.configService.get<string>('seqLogger.apiKey');
  }

  get seqServerUrl(): string {
    return this.configService.get<string>('seqLogger.serverUrl');
  }

  get seqApiUrl(): string {
    return this.configService.get<string>('seqLogger.apiUrl');
  }

  get seqServiceName(): string {
    return (
      this.configService.get<string>('seqLogger.serviceName') ||
      this.appName ||
      DEFAULT_SEQ_SERVICE_NAME
    );
  }

  get seqApplicationName(): string {
    return (
      this.configService.get<string>('seqLogger.applicationName') ||
      DEFAULT_SEQ_APPLICATION_NAME
    );
  }

  get mongoConfig(): string {
    const name = this.configService.get<string>('mongoDatabase.name');
    const port = this.configService.get<string>('mongoDatabase.port');
    const host = this.configService.get<string>('mongoDatabase.host');
    const password =
      this.configService.get<string>('mongoDatabase.password') || null;
    const username =
      this.configService.get<string>('mongoDatabase.username') || null;

    if (password && username) {
      const caCertPath = path.resolve(__dirname, '../../../global-bundle.pem');
      // allow connect to dev db from local
      if (this.appEnv === ENodeEnv.LOCAL) {
        return `mongodb://${username}:${password}@${host}:27017/?tls=true&tlsCAFile=${caCertPath}&readPreference=secondaryPreferred&retryWrites=false&tlsAllowInvalidHostnames=true&directConnection=true`;
      }
      return `mongodb://${username}:${password}@${host}:27017/?tls=true&tlsCAFile=${caCertPath}&readPreference=secondaryPreferred&retryWrites=false&directConnection=true`;
    }

    return `mongodb://${host}:${port}/${name}`;
  }

  get postgresConfig(): IPostgresConfig {
    return {
      host: this.configService.get<string>('postgresDatabase.host'),
      port: this.configService.get<number>('postgresDatabase.port'),
      username: this.configService.get<string>('postgresDatabase.username'),
      password: this.configService.get<string>('postgresDatabase.password'),
      database: this.configService.get<string>('postgresDatabase.name'),
      logging: this.configService.get<boolean>('postgresDatabase.logging'),
    };
  }

  get oktaIssuer(): string {
    return this.configService.get<string>('okta.issuer');
  }

  get oktaClientId(): string {
    return this.configService.get<string>('okta.clientId');
  }

  get oktaAudience(): string {
    return this.configService.get<string>('okta.audience');
  }

  get awsS3BucketNameOpPlan(): string {
    return this.configService.get<string>('aws.s3.opPlanBucketName');
  }

  get awsS3PdfBucketNameOpPlan(): string {
    return this.configService.get<string>('aws.s3.opPlanPdfBucketName');
  }

  get awsS3AttachmentsBucketName(): string {
    return this.configService.get<string>('aws.s3.attachmentsBucketName');
  }

  get awsS3BucketNameUsersUploadBulkTemplate(): string {
    return this.configService.get<string>(
      'aws.s3.usersBulkUploadTemplateBucketName',
    );
  }

  get awsS3UsersBulkUploadTemplateFileName(): string {
    return this.configService.get<string>(
      'aws.s3.usersBulkUploadTemplateFileName',
    );
  }

  get awsS3BucketNameWorkEntitiesImportTemplate(): string {
    return this.configService.get<string>(
      'aws.s3.workEntitiesImportTemplateBucketName',
    );
  }

  get awsS3WorkEntitiesImportTemplateFileName(): string {
    return this.configService.get<string>(
      'aws.s3.workEntitiesImportTemplateFileName',
    );
  }

  get awsS3CrrImportTemplateFileName(): string {
    return this.configService.get<string>('aws.s3.crrImportTemplateFileName');
  }

  get awsS3CrrImportTemplateFileNameXlsx(): string {
    return this.configService.get<string>(
      'aws.s3.crrImportTemplateFileNameXlsx',
    );
  }

  get awsS3BucketNameCrrImportTemplate(): string {
    return this.configService.get<string>('aws.s3.crrImportTemplateBucketName');
  }

  get sesConfig(): SESConfig {
    return this.configService.get('aws.ses');
  }

  get mailingSmtpConfig(): SMTPConfig {
    return this.configService.get('mailing.smtp');
  }

  get supersetConfig(): SupersetConfig {
    return {
      url: this.configService.get('superset.url'),
      apiToken: this.configService.get('superset.apiToken'),
      password: this.configService.get('superset.password'),
      provider: this.configService.get('superset.provider'),
    };
  }

  get redisConfig(): RedisConfig {
    return {
      host: this.configService.get<string>('redis.host'),
      port: Number(this.configService.get<string>('redis.port')),
      passwordTLS: this.configService.get<string>('redis.passwordTLS'),
      tlsEnabled: this.appEnv !== ENodeEnv.LOCAL,
    };
  }

  get sqsPdfGenerationQueue(): string {
    return this.configService.get('aws.sqs.pdfGenerationLambdaQueue');
  }

  get generalSettingsConfig(): GeneralSettingsConfig {
    return {
      opYears: {
        earliest: this.configService.get<number>('general.opYears.earliest'),
        window: this.configService.get<number>('general.opYears.window'),
      },
    };
  }
}
