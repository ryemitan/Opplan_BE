import { forwardRef, Module } from '@nestjs/common';
import { OperationalPlanVersionService } from '@modules/operational-plan-version/operational-plan-version.service';
import { OperationalPlanVersionController } from '@modules/operational-plan-version/operational-plan-version.controller';
import { MongooseModule } from '@nestjs/mongoose';
import {
  OperationalPlanVersion,
  OperationalPlanVersionSchema,
} from '@common/database/schemas/operation-plan-version.schema';
import { OperationalPlanVersionRepository } from '@modules/operational-plan-version/operational-plan-version.repository';
import { UserModule } from '@modules/user/user.module';
import { OperationPlanModule } from '@modules/operation-plan/operation-plan.module';

@Module({
  imports: [
    MongooseModule.forFeature([
      {
        name: OperationalPlanVersion.name,
        schema: OperationalPlanVersionSchema,
      },
    ]),
    UserModule,
    forwardRef(() => OperationPlanModule),
  ],
  providers: [OperationalPlanVersionService, OperationalPlanVersionRepository],
  controllers: [OperationalPlanVersionController],
  exports: [OperationalPlanVersionService],
})
export class OperationalPlanVersionModule {}
