import { forwardRef, Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { OperationPlanService } from '@modules/operation-plan/operation-plan.service';
import { OperationPlanController } from '@modules/operation-plan/operation-plan.controller';
import {
  OperationPlanSchema,
  OperationPlan,
} from '@common/database/schemas/operation-plan.schema';
import { DepartmentModule } from '@modules/department/department.module';
import { OperationPlanRepository } from '@modules/operation-plan/operation-plan.repository';
import { DivisionModule } from '@modules/division/division.module';
import { UserModule } from '@modules/user/user.module';
import { OperationalPlanReviewModule } from '@modules/operational-plan-review/operational-plan-review.module';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: OperationPlan.name, schema: OperationPlanSchema },
    ]),
    DepartmentModule,
    DivisionModule,
    UserModule,
    forwardRef(() => OperationalPlanReviewModule),
  ],
  providers: [OperationPlanRepository, OperationPlanService],
  controllers: [OperationPlanController],
  exports: [OperationPlanRepository],
})
export class OperationPlanModule {}
