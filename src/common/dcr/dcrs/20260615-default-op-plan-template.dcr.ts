import { INestApplicationContext } from '@nestjs/common';
import { AppLogger } from '@modules/app-logger/app-logger.service';
import { OpPlanTemplateRepository } from '@modules/op-plan-template/repositories/op-plan-template.repository';
import { EOpPlanTemplateStatus } from '@modules/op-plan-template/enums/op-plan-template-status.enum';

const STANDARD_TEMPLATE_NAME = 'Standard Template';

export const DCR_20260615_DEFAULT_OP_PLAN_TEMPLATE = {
  key: '20260615-DEFAULT-OP-PLAN-TEMPLATE',

  run: async (app: INestApplicationContext) => {
    const logger = app.get(AppLogger);

    try {
      logger.log('DCR', 'Running DCR: 20260615-DEFAULT-OP-PLAN-TEMPLATE');

      const opPlanTemplateRepository = app.get(OpPlanTemplateRepository);

      const alreadyExists = await opPlanTemplateRepository.exists({
        name: STANDARD_TEMPLATE_NAME,
      });

      if (alreadyExists) {
        logger.log(
          'DCR',
          `Standard Template already exists, skipping creation.`,
        );
        return;
      }

      await opPlanTemplateRepository.create({
        name: STANDARD_TEMPLATE_NAME,
        status: EOpPlanTemplateStatus.UNPUBLISHED,
        year: null,
        createdByUser: null,
      });

      logger.log(
        'DCR',
        '20260615-DEFAULT-OP-PLAN-TEMPLATE completed. Standard Template created.',
      );
    } catch (error) {
      logger.error(
        'DCR',
        'Error while running DCR: 20260615-DEFAULT-OP-PLAN-TEMPLATE',
      );
      logger.error('DCR', (error as Error).message);
      throw error;
    }
  },
};
