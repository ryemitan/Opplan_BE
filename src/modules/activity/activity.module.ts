import { Module } from '@nestjs/common';
import { ActivityService } from './activity.service';
import { ActivityController } from './activity.controller';
import { ActivityRepository } from '@modules/activity/repositories/activity-repository';
import { SequelizeModule } from '@nestjs/sequelize';
import { Activity } from '@common/database/models/activity.model';
import { ActivityToDepartment } from '@common/database/models/activities-to-departments.model';
import { ActivityToDivision } from '@common/database/models/activities-to-divisions.model';
import { UserModule } from '@modules/user/user.module';
import { ActivitiesToOperationPlans } from '@common/database/models/activities-to-operation-plans.model';
import { ActivityToOperationPlansRepository } from '@modules/activity/repositories/activity-to-operation-plans-repository';
import { OperationPlanComponentModule } from '@modules/operation-plan-components/operation-plan-component.module';
import { ActivityStep } from '@common/database/models/activity-step.model';
import { ActivityStepRepository } from '@modules/activity/repositories/activity-step.repository';

@Module({
  imports: [
    SequelizeModule.forFeature([
      Activity,
      ActivityToDepartment,
      ActivityToDivision,
      ActivitiesToOperationPlans,
      ActivityStep,
    ]),
    UserModule,
    OperationPlanComponentModule,
  ],
  controllers: [ActivityController],
  providers: [
    ActivityService,
    ActivityRepository,
    ActivityToOperationPlansRepository,
    ActivityStepRepository,
  ],
  exports: [ActivityService, ActivityStepRepository, ActivityRepository],
})
export class ActivityModule {}
