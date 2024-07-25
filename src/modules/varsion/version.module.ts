import { Module } from '@nestjs/common';
import { VersionService } from '@modules/varsion/version.service';
import { VersionController } from '@modules/varsion/version.controller';

@Module({
  imports: [],
  providers: [VersionService],
  controllers: [VersionController],
})
export class VersionModule {}
