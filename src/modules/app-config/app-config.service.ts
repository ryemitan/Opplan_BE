import { IPostgresConfig } from '@common/interfaces/postgres-config.interface';
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ENodeEnv } from '@common/enums/node-env.enum';

@Injectable()
export class AppConfigService {
  constructor(private readonly configService: ConfigService) {}

  get appEnv(): ENodeEnv {
    return this.configService.get<ENodeEnv>('app.env');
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

  get mongoConfig(): {
    uri: string;
    auth?: { password: string; username: string };
  } {
    // const name = this.configService.get<string>('mongoDatabase.name');
    const port = this.configService.get<string>('mongoDatabase.port');
    const host = this.configService.get<string>('mongoDatabase.host');
    const password =
      this.configService.get<string>('mongoDatabase.password') || null;
    const username =
      this.configService.get<string>('mongoDatabase.username') || null;
    // const uri = `mongodb://${host}:${port}/${name}`;
    const uri = `mongodb://${host}:${port}`;

    if (password && username) {
      return {
        uri,
        auth: {
          password,
          username,
        },
      };
    }

    return {
      uri,
    };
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
