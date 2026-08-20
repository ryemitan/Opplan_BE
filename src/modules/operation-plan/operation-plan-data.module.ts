import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import {
  OperationPlan,
  OperationPlanSchema,
} from '@common/database/schemas/operation-plan.schema';
import { OperationPlanRepository } from '@modules/operation-plan/repositories/operation-plan.repository';

/**
 * AOP-6910 — data-only slice of the operation-plan module, mirroring
 * `ObjectiveDataModule`.
 *
 * The departments list needs a single OP-plan read (`canUpgrade`, AC 3.a) but
 * importing the full `OperationPlanModule` creates a **module-level** cycle:
 * `DepartmentModule -> OperationPlanModule -> FileModule -> DepartmentModule`.
 * `forwardRef()` cannot fix that — it defers Nest's resolution, not the ES
 * `import`, so `DepartmentModule` is still mid-evaluation (and therefore
 * `undefined`) when `file.module.ts` reads it. Eleven modules import
 * `DepartmentModule`, so wrapping each in `forwardRef` would be whack-a-mole.
 *
 * This module has no cycle: `OperationPlanRepository` injects nothing but the
 * Mongoose model. Consumers outside operation-plan should import this rather
 * than the full module when all they need is a read.
 *
 * @TODO mirrors the ObjectiveDataModule note — token injection would remove the
 * need for these data-only modules entirely.
 */
@Module({
  imports: [
    MongooseModule.forFeature([
      { name: OperationPlan.name, schema: OperationPlanSchema },
    ]),
  ],
  providers: [OperationPlanRepository],
  exports: [OperationPlanRepository],
})
export class OperationPlanDataModule {}
