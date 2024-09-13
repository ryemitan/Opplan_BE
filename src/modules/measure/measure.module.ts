import { Module } from '@nestjs/common';
import { SequelizeModule } from '@nestjs/sequelize';
import { UserModule } from '@modules/user/user.module';
import { Measure } from '@common/database/models/measure.model';
import { MeasureService } from '@modules/measure/measure.service';
import { MeasureRepository } from '@modules/measure/repositories/measure.repository';
import { MeasureController } from '@modules/measure/measure.controller';
import { TargetTypeModule } from '@modules/target-type/target-type.module';
import { MeasureToOperationPlan } from '@common/database/models/measure-to-operation-plan.model';
import { OperationPlanToMeasureModule } from '@modules/operation-plan-to-measure/operation-plan-to-measure.module';
import { OperationPlanModule } from '@modules/operation-plan/operation-plan.module';
import { OperationPlanComponentModule } from '@modules/operation-plan-components/operation-plan-component.module';

@Module({
  imports: [
    SequelizeModule.forFeature([Measure, MeasureToOperationPlan]),
    UserModule,
    TargetTypeModule,
    OperationPlanToMeasureModule,
    OperationPlanModule,
    OperationPlanComponentModule,
  ],
  providers: [MeasureService, MeasureRepository],
  controllers: [MeasureController],
  exports: [MeasureService],
})
export class MeasureModule {}
