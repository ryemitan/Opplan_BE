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
    const name = this.configService.get<string>('database.name');
    const port = this.configService.get<string>('database.port');
    const host = this.configService.get<string>('database.host');

    return `mongodb://${host}:${port}/${name}`;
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
