import { JobTitle } from '@common/database/models/job-title.model';
import { JobTitleController } from '@modules/job-title/job-title.controller';
import { JobTitleRepository } from '@modules/job-title/job-title.repository';
import { JobTitleService } from '@modules/job-title/job-title.service';
import { UserModule } from '@modules/user/user.module';
import { Module } from '@nestjs/common';
import { SequelizeModule } from '@nestjs/sequelize';

@Module({
  imports: [SequelizeModule.forFeature([JobTitle]), UserModule],
  providers: [JobTitleService, JobTitleRepository],
  controllers: [JobTitleController],
  exports: [JobTitleService],
})
export class JobTitleModule {}
