import { INestApplicationContext } from '@nestjs/common';
import { AppLogger } from '@modules/app-logger/app-logger.service';
import { OperationPlanRepository } from '@modules/operation-plan/repositories/operation-plan.repository';
import { OperationPlanCopyRepository } from '@modules/operation-plan/repositories/operation-plan-copy.repository';
import { OperationalPlanVersionRepository } from '@modules/operational-plan-version/operational-plan-version.repository';

function toRichText(value: unknown): unknown {
  if (typeof value !== 'string') {
    return value;
  }

  if (value === '') {
    return {
      root: {
        children: [
          {
            children: [],
            direction: null,
            format: '',
            indent: 0,
            type: 'paragraph',
            version: 1,
            textFormat: 0,
            textStyle: '',
          },
        ],
        direction: null,
        format: '',
        indent: 0,
        type: 'root',
        version: 1,
      },
    };
  }

  return {
    root: {
      children: [
        {
          children: [
            {
              detail: 0,
              format: 0,
              mode: 'normal',
              style: '',
              text: value,
              type: 'text',
              version: 1,
            },
          ],
          direction: null,
          format: '',
          indent: 0,
          type: 'paragraph',
          version: 1,
          textFormat: 0,
          textStyle: '',
        },
      ],
      direction: null,
      format: '',
      indent: 0,
      type: 'root',
      version: 1,
    },
  };
}

function migrateTableDataRows(
  rows: any[],
  keys: string[],
): { changed: boolean; fieldsUpdated: number } {
  let changed = false;
  let fieldsUpdated = 0;

  for (const row of rows) {
    for (const key of keys) {
      if (key in row && typeof row[key] === 'string') {
        row[key] = toRichText(row[key]);
        changed = true;
        fieldsUpdated++;
      }
    }
  }

  return { changed, fieldsUpdated };
}

function migrateDocument(doc: any): {
  changed: boolean;
  fieldsUpdated: number;
} {
  let changed = false;
  let fieldsUpdated = 0;

  const sections = doc.sections;
  if (!sections) return { changed, fieldsUpdated };

  // section2: workPrograms
  const workPrograms: any[] = sections.section2?.workPrograms;
  if (Array.isArray(workPrograms)) {
    for (const wp of workPrograms) {
      const strategicRows: any[] = wp.strategicTable?.data;
      if (Array.isArray(strategicRows)) {
        const result = migrateTableDataRows(strategicRows, [
          'activityToBeImplemented',
          'detailedDescription',
          'specificActivitiesInvolved',
          'measurableTargets',
          'timeline',
        ]);
        if (result.changed) {
          changed = true;
          fieldsUpdated += result.fieldsUpdated;
        }
      }

      const fundingRows: any[] = wp.fundingStrategiesTable?.data;
      if (Array.isArray(fundingRows)) {
        const result = migrateTableDataRows(fundingRows, [
          'fundingStrategies',
          'detailedDescription',
          'specificActivitiesInvolved',
          'measurableTargets',
          'timeline',
        ]);
        if (result.changed) {
          changed = true;
          fieldsUpdated += result.fieldsUpdated;
        }
      }

      const newProductsRows: any[] = wp.newProductsTable?.data;
      if (Array.isArray(newProductsRows)) {
        const result = migrateTableDataRows(newProductsRows, [
          'proposedProduct',
          'briefDescription',
          'implementationTimeline',
        ]);
        if (result.changed) {
          changed = true;
          fieldsUpdated += result.fieldsUpdated;
        }
      }
    }
  }

  // section3: keyProcessesTable
  const keyProcessesRows: any[] = sections.section3?.keyProcessesTable?.data;
  if (Array.isArray(keyProcessesRows)) {
    const result = migrateTableDataRows(keyProcessesRows, [
      'keyProcesses',
      'outcomes',
      'deliverables',
      'primaryCustomers',
    ]);
    if (result.changed) {
      changed = true;
      fieldsUpdated += result.fieldsUpdated;
    }
  }

  // section8: table
  const risksRows: any[] = sections.section8?.table?.data;
  if (Array.isArray(risksRows)) {
    const result = migrateTableDataRows(risksRows, ['risks', 'mitigants']);
    if (result.changed) {
      changed = true;
      fieldsUpdated += result.fieldsUpdated;
    }
  }

  return { changed, fieldsUpdated };
}

export const DCR_20260318_TABLE_RICH_FORMAT_MIGRATION = {
  key: '20260318-TABLE-RICH-FORMAT-MIGRATION',

  run: async (app: INestApplicationContext) => {
    const logger = app.get(AppLogger);

    try {
      logger.log('DCR', 'Running DCR: 20260318-TABLE-RICH-FORMAT-MIGRATION.ts');

      const operationPlanRepository = app.get(OperationPlanRepository);
      const operationPlanCopyRepository = app.get(OperationPlanCopyRepository);
      const operationPlanVersionRepository = app.get(
        OperationalPlanVersionRepository,
      );

      const collections = [
        {
          docs: await operationPlanRepository.findAll(),
          repo: operationPlanRepository,
          type: 'operationPlans',
        },
        {
          docs: await operationPlanCopyRepository.findAll(),
          repo: operationPlanCopyRepository,
          type: 'operationPlanCopies',
        },
        {
          docs: await operationPlanVersionRepository.findAll(),
          repo: operationPlanVersionRepository,
          type: 'operationPlanVersions',
        },
      ] as const;

      for (const { docs, repo, type } of collections) {
        let modifiedDocs = 0;
        let totalFieldsUpdated = 0;

        for (const doc of docs) {
          const documentId =
            typeof doc._id === 'string' ? doc._id : doc._id.toString();

          const { changed, fieldsUpdated } = migrateDocument(doc);

          if (changed) {
            await (repo as any).update(documentId, doc);
            modifiedDocs++;
            totalFieldsUpdated += fieldsUpdated;
          }
        }

        logger.log(
          'DCR',
          `[${type}] Modified documents: ${modifiedDocs}, fields updated: ${totalFieldsUpdated}`,
        );
      }

      logger.log('DCR', '20260318-TABLE-RICH-FORMAT-MIGRATION completed.');
    } catch (error) {
      logger.error(
        'DCR',
        'Error while running DCR: 20260318-TABLE-RICH-FORMAT-MIGRATION.ts',
      );
      logger.error('DCR', (error as Error).message);
      throw error;
    }
  },
};
