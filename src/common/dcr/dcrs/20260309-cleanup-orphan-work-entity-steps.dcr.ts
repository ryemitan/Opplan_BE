import { Sequelize } from 'sequelize-typescript';
import { AppLogger } from '@modules/app-logger/app-logger.service';
import { INestApplicationContext } from '@nestjs/common';
import { Op } from 'sequelize';
import { OperationPlanRepository } from '@modules/operation-plan/repositories/operation-plan.repository';
import { OperationPlanCopyRepository } from '@modules/operation-plan/repositories/operation-plan-copy.repository';
import { OperationalPlanVersionRepository } from '@modules/operational-plan-version/operational-plan-version.repository';
import { WorkEntityStepRepository } from '@modules/work-entity/repositories/work-entity-step.repository';

export const DCR_20260309_CLEANUP_ORPHAN_WORK_ENTITY_STEPS = {
  key: '20260309-CLEANUP-ORPHAN-WORK-ENTITY-STEPS',

  run: async (app: INestApplicationContext) => {
    const logger = app.get(AppLogger);
    const sequelize = app.get(Sequelize);
    const transaction = await sequelize.transaction();

    try {
      logger.log(
        'DCR',
        'Running DCR: 20260309-CLEANUP-ORPHAN-WORK-ENTITY-STEPS.ts',
      );

      const operationPlanRepository = app.get(OperationPlanRepository);
      const operationPlanCopyRepository = app.get(OperationPlanCopyRepository);
      const operationPlanVersionRepository = app.get(
        OperationalPlanVersionRepository,
      );
      const workEntityStepRepository = app.get(WorkEntityStepRepository);

      // Collect all valid document IDs from the three MongoDB collections.
      const [operationPlans, copies, versions] = await Promise.all([
        operationPlanRepository.findAll(),
        operationPlanCopyRepository.findAll(),
        operationPlanVersionRepository.findAll(),
      ]);

      const validDocumentIds = new Set<string>([
        ...operationPlans.map((doc) => doc._id.toString()),
        ...copies.map((doc) => doc._id.toString()),
        ...versions.map((doc) => doc._id.toString()),
      ]);

      logger.log(
        'DCR',
        `Valid document IDs found: ${validDocumentIds.size} (opplan: ${operationPlans.length}, copies: ${copies.length}, versions: ${versions.length})`,
      );

      // Fetch all work_entity_step rows from Postgres.
      const allSteps = await workEntityStepRepository.findAll(transaction);

      const orphanDocumentIds = [
        ...new Set(
          allSteps
            .filter((step) => !validDocumentIds.has(step.documentId))
            .map((step) => step.documentId),
        ),
      ];

      logger.log('DCR', `Total work_entity_step rows: ${allSteps.length}`);
      logger.log(
        'DCR',
        `Orphaned document IDs (not in any MongoDB collection): ${orphanDocumentIds.length}`,
      );

      if (orphanDocumentIds.length > 0) {
        orphanDocumentIds.forEach((id) =>
          logger.log('DCR', `  Orphaned documentId: ${id}`),
        );

        const deleted = await workEntityStepRepository.delete(
          { where: { documentId: { [Op.in]: orphanDocumentIds } } },
          transaction,
        );

        logger.log('DCR', `Deleted ${deleted} orphaned work_entity_step rows.`);
      } else {
        logger.log('DCR', 'No orphaned rows found, nothing to delete.');
      }

      await transaction.commit();
    } catch (error) {
      await transaction.rollback();
      logger.error(
        'Error while running DCR: 20260309-CLEANUP-ORPHAN-WORK-ENTITY-STEPS.ts',
      );
      logger.error(error);
      throw error;
    }
  },
};
