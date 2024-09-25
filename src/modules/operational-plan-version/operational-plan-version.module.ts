import { Module } from '@nestjs/common';
import { OperationalPlanVersionService } from '@modules/operational-plan-version/operational-plan-version.service';
import { OperationalPlanVersionController } from '@modules/operational-plan-version/operational-plan-version.controller';
import { MongooseModule } from '@nestjs/mongoose';
import {
  OperationalPlanVersion,
  OperationalPlanVersionSchema,
} from '@common/database/schemas/operation-plan-version.schema';
import { OperationalPlanVersionRepository } from '@modules/operational-plan-version/operational-plan-version.repository';
import { UserModule } from '@modules/user/user.module';

@Module({
  imports: [
    MongooseModule.forFeature([
      {
        name: OperationalPlanVersion.name,
        schema: OperationalPlanVersionSchema,
      },
    ]),
    UserModule,
  ],
  providers: [OperationalPlanVersionService, OperationalPlanVersionRepository],
  controllers: [OperationalPlanVersionController],
  exports: [OperationalPlanVersionService],
})
export class OperationalPlanVersionModule {}
