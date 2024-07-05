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
}
