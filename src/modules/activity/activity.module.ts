import { Module } from '@nestjs/common';
import { ActivityService } from './activity.service';
import { ActivityController } from './activity.controller';
import { ActivityRepository } from '@modules/activity/repositories/activity-repository';
import { SequelizeModule } from '@nestjs/sequelize';
import { Activity } from '@common/database/models/activity.model';
import { ActivityToDepartment } from '@common/database/models/activities-to-departments.model';
import { ActivityToDivision } from '@common/database/models/activities-to-divisions.model';
import { UserModule } from '@modules/user/user.module';

@Module({
  imports: [
    SequelizeModule.forFeature([
      Activity,
      ActivityToDepartment,
      ActivityToDivision,
    ]),
    UserModule,
  ],
  controllers: [ActivityController],
  providers: [ActivityService, ActivityRepository],
  exports: [ActivityService],
})
export class ActivityModule {}
