import { forwardRef, Module } from '@nestjs/common';
import { OperationPlanComponentService } from '@modules/operation-plan-components/operation-plan-component.service';
import { OperationPlanModule } from '@modules/operation-plan/operation-plan.module';

@Module({
  imports: [forwardRef(() => OperationPlanModule)],
  providers: [OperationPlanComponentService],
  exports: [OperationPlanComponentService],
})
export class OperationPlanComponentModule {}
