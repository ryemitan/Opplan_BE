import { Controller, Get } from '@nestjs/common';
import { VersionService } from './version.service';
import { ApiTags } from '@nestjs/swagger';

@Controller('version')
@ApiTags('version')
export class VersionController {
  constructor(private readonly versionService: VersionService) {}

  @Get()
  async getVersion(): Promise<any> {
    return {
      version: this.versionService.getVersion(),
    };
  }
}
