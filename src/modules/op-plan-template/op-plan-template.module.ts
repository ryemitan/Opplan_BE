import { forwardRef, Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import {
  OpPlanTemplate,
  OpPlanTemplateSchema,
} from '@common/database/schemas/op-plan-template.schema';
import { OpPlanTemplateRepository } from '@modules/op-plan-template/repositories/op-plan-template.repository';
import { OpPlanTemplateService } from '@modules/op-plan-template/op-plan-template.service';
import { OpPlanTemplateController } from '@modules/op-plan-template/op-plan-template.controller';
import { UserModule } from '@modules/user/user.module';
import { OPRedisModule } from '@modules/redis/redis.module';
import { OperationPlanModule } from '@modules/operation-plan/operation-plan.module';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: OpPlanTemplate.name, schema: OpPlanTemplateSchema },
    ]),
    UserModule,
    OPRedisModule,
    forwardRef(() => OperationPlanModule),
  ],
  providers: [OpPlanTemplateRepository, OpPlanTemplateService],
  controllers: [OpPlanTemplateController],
  exports: [OpPlanTemplateRepository],
})
export class OpPlanTemplateModule {}
