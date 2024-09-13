import { Module } from '@nestjs/common';
import { SequelizeModule } from '@nestjs/sequelize';
import { MeasureToOperationPlan } from '@common/database/models/measure-to-operation-plan.model';
import { OperationPlanToMeasureService } from '@modules/operation-plan-to-measure/operation-plan-to-measure.service';
import { MeasureToOperationPlansRepository } from '@modules/operation-plan-to-measure/operation-plan-to-measure.repository';
import { Measure } from '@common/database/models/measure.model';

@Module({
  imports: [SequelizeModule.forFeature([MeasureToOperationPlan, Measure])],
  providers: [MeasureToOperationPlansRepository, OperationPlanToMeasureService],
  exports: [OperationPlanToMeasureService],
})
export class OperationPlanToMeasureModule {}
