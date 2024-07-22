import { IPostgresConfig } from '@common/interfaces/postgres-config.interface';
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

@Injectable()
export class AppConfigService {
  constructor(private readonly configService: ConfigService) {}

  get appEnv(): string {
    return this.configService.get<string>('app.env');
  }

  get appName(): string {
    return this.configService.get<string>('app.name');
  }

  get seqApiKey(): string {
    return this.configService.get<string>('seqLogger.apiKey');
  }

  get seqServerUrl(): string {
    return this.configService.get<string>('seqLogger.serverUrl');
  }

  get mongoConnectionUrl(): string {
    const name = this.configService.get<string>('mongoDatabase.name');
    const userName = this.configService.get<string>('mongoDatabase.username');
    const password = this.configService.get<string>('mongoDatabase.password');
    const port = this.configService.get<string>('mongoDatabase.port');
    const host = this.configService.get<string>('mongoDatabase.host');

    return `mongodb://${userName}:${password}@${host}:${port}/${name}`;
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
}
