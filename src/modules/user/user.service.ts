import { Injectable } from '@nestjs/common';
import { AppConfigService } from '@modules/app-config/app-config.service';
import { AppLogger } from '@modules/app-logger/app-logger.service';

@Injectable()
export class UserService {
  constructor(
    private readonly config: AppConfigService,
    private readonly logger: AppLogger,
  ) {}

  hello(): string {
    this.logger.error('NEW_LOG', { data: 'Hello' });
    return `Hello World! port: ${this.config.appEnv}`;
  }
}
