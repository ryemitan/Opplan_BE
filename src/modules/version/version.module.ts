import { Module } from '@nestjs/common';
import { VersionService } from '@modules/version/version.service';
import { VersionController } from '@modules/version/version.controller';

@Module({
  imports: [],
  providers: [VersionService],
  controllers: [VersionController],
})
export class VersionModule {}
