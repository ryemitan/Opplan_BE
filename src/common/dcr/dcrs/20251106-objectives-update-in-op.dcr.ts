import { Sequelize } from 'sequelize-typescript';
import { AppLogger } from '@modules/app-logger/app-logger.service';
import { INestApplicationContext } from '@nestjs/common';
import { ObjectiveRepository } from '@modules/objective/repositories/objective.repository';
import { EAssessmentLevelIdObjective } from '@common/enums/assessment-level.enum';
import { OperationPlanRepository } from '@modules/operation-plan/repositories/operation-plan.repository';
import { OperationPlanCopyRepository } from '@modules/operation-plan/repositories/operation-plan-copy.repository';
import { OperationalPlanVersionRepository } from '@modules/operational-plan-version/operational-plan-version.repository';
import { OperationPlanService } from '@modules/operation-plan/operation-plan.service';
import { OperationPlan } from '@common/database/schemas/operation-plan.schema';
import { ObjectivesToOperationPlansRepository } from '@modules/objective/repositories/objectives-to-operation-plans.repository';
import { ObjectivesToOperationPlans } from '@common/database/models/objectives-to-operation-plans.model';

export const DCR_20251106_OBJECTIVES_UPDATE_IN_OP = {
  key: '20251106-OBJECTIVES-UPDATE-IN-OP',

  run: async (app: INestApplicationContext) => {
    const logger = app.get(AppLogger);
    const sequelize = app.get(Sequelize);
    const transaction = await sequelize.transaction();

    try {
      logger.log('DCR', 'Running DCR: 20251106-OBJECTIVES-UPDATE-IN-OP.ts');
      const objectiveRepository = app.get(ObjectiveRepository);
      const operationPlanRepository = app.get(OperationPlanRepository);
      const operationPlanCopyRepository = app.get(OperationPlanCopyRepository);
      const operationPlanVersionRepository = app.get(
        OperationalPlanVersionRepository,
      );
      const operationPlanService = app.get(OperationPlanService);
      const objectivesToOperationPlansRepository = app.get(
        ObjectivesToOperationPlansRepository,
      );

      // 1. Postgres. Update objectives: tier 7->6 for standalone deps
      const objectives = await objectiveRepository.findMany(
        {},
        EAssessmentLevelIdObjective.TIER_2_5,
      );
      // locate standalone objectives
      const tier2Objectives = [];
      const tier25Objectives = [];
      const invalidObjectives = [];
      objectives.rows.forEach((o) => {
        if (o.departments[0]?.divisionId === null) {
          tier2Objectives.push(o);
        } else if (o.departments[0]?.divisionId !== null) {
          tier25Objectives.push(o);
        } else {
          invalidObjectives.push(o);
        }
      });

      const updatedObjectives = await objectiveRepository.bulkUpdateTiers(
        tier2Objectives.map((o) => o.id),
        EAssessmentLevelIdObjective.TIER_2,
        transaction,
      );

      // 4. Mongo. Update objectviesActivitiesHierarchy in all documents (3 collections). Change tierIds if needed.
      // 5. Mongo. Update tierTrackingLevel for activities in section4 (maybe not)
      const operationPlans = await operationPlanRepository.findAll();
      const copies = await operationPlanCopyRepository.findAll();
      const versions = await operationPlanVersionRepository.findAll();

      const updatedHierarchy = [];
      const updatedTierTracking = [];
      const objectivesInOperationPlans = new Map<string, Set<number>>();

      const updateTierIds = (nodes: any[]): boolean => {
        let changed = false;
        for (const node of nodes) {
          if (tier2Objectives.find((o) => o.id === node.id)) {
            node.tierId = EAssessmentLevelIdObjective.TIER_2;
            changed = true;
          }
          if (node.children && node.children.length > 0) {
            if (updateTierIds(node.children)) {
              changed = true;
            }
          }
        }
        return changed;
      };

      const updateTierTrackingLevel = (entities: any): boolean => {
        const entitiesTypes = [
          '1',
          '2',
          '3',
          '4',
          'STEP',
          'INITIATIVE',
          'PROGRAMME',
          'PROJECT',
          'KEY-ACTIVITY',
          'ACTIVITY',
        ];
        let changed = false;
        for (const entity of entities) {
          const typeStr = String(entity.type);

          if (entitiesTypes.includes(typeStr)) {
            const ttls = entity.tierTrackingLevel;
            if (Array.isArray(ttls) && ttls.length > 0) {
              for (const ttl of ttls) {
                if (ttl.title === 'Tier 2') {
                  ttl.title = 'Tier 2.5';
                  changed = true;
                } else if (ttl.title === 'Tier 1.75') {
                  ttl.title = 'Tier 2';
                  changed = true;
                }
              }
            }
          }
          if (Array.isArray(entity.children) && entity.children.length > 0) {
            if (updateTierTrackingLevel(entity.children)) {
              changed = true;
            }
          }
        }
        return changed;
      };

      const collections = [
        {
          docs: operationPlans,
          repo: operationPlanRepository,
          type: 'operationPlans',
        },
        {
          docs: copies,
          repo: operationPlanCopyRepository,
          type: 'operationPlanCopies',
        },
        {
          docs: versions,
          repo: operationPlanVersionRepository,
          type: 'operationPlanVersions',
        },
      ] as const;

      for (const { docs, repo, type } of collections) {
        for (const doc of docs) {
          const documentId =
            typeof doc._id === 'string' ? doc._id : doc._id.toString();

          // update hierarchy in place
          const hierarchy =
            doc.sections?.['section4']?.objectviesActivitiesHierarchy;
          if (hierarchy) {
            if (updateTierIds(hierarchy)) {
              updatedHierarchy.push({ documentId, type });
            }
          }

          // update tierTrackingLevel in place
          const entities = doc.sections?.['section4']?.entities;
          if (entities && entities.length > 0) {
            if (updateTierTrackingLevel(entities)) {
              updatedTierTracking.push({ documentId, type });
            }
          }

          // save updates
          await (repo as any).update(documentId, doc);

          // save objectives used in opreation plan (only for main collection)
          if (type === 'operationPlans') {
            const objectivesIdsInDoc = operationPlanService.getObjectiveItemsId(
              doc as OperationPlan,
            );
            const objectivesIdsSet = new Set<number>(objectivesIdsInDoc);
            // set only if there are objectives
            if (objectivesIdsSet.size > 0) {
              objectivesInOperationPlans.set(documentId, objectivesIdsSet);
            }
          }
        }
      }

      // 6. Postgres. Update objectives_to_operation_plans table.
      await objectivesToOperationPlansRepository.delete(
        { where: {} },
        transaction,
      );

      // build all records from the map
      const records: Partial<ObjectivesToOperationPlans>[] = Array.from(
        objectivesInOperationPlans.entries(),
      ).flatMap(([operationPlanId, objectiveIdsSet]) =>
        Array.from(objectiveIdsSet).map((objectiveId) => ({
          objectiveId,
          operationPlanId,
        })),
      );

      // load existing objective IDs
      const allObjectives = await objectiveRepository.findMany({}, null);
      const existingObjectiveIds = new Set(allObjectives.rows.map((o) => o.id));

      // split into valid / invalid records
      const { validRecords, invalidRecords } = records.reduce(
        (acc, record) => {
          const exists = existingObjectiveIds.has(record.objectiveId!);
          (exists ? acc.validRecords : acc.invalidRecords).push(record);
          return acc;
        },
        {
          validRecords: [] as Partial<ObjectivesToOperationPlans>[],
          invalidRecords: [] as Partial<ObjectivesToOperationPlans>[],
        },
      );

      // warn if there are operation plans pointing to missing objectives
      if (invalidRecords.length > 0) {
        const operationPlansWithInvalidObjectives = new Set(
          invalidRecords.map((r) => r.operationPlanId as string),
        );

        logger.warn(
          'DCR',
          `The following operation plans have invalid objectives that do not exist in the objectives table: ${Array.from(
            operationPlansWithInvalidObjectives,
          ).join(', ')}`,
        );
      }

      // recreate valid links
      await objectivesToOperationPlansRepository.bulkCreate(
        validRecords,
        transaction,
      );

      // results
      logger.log('DCR', 'DCR data correction results:');
      logger.log('DCR', `Updated objectives count: ${updatedObjectives || 0}`);
      logger.log(
        'DCR',
        `Updated hierarchy count: ${updatedHierarchy.length || 0}`,
      );
      logger.log(
        'DCR',
        `Updated tierTrackingLevel count: ${updatedTierTracking.length || 0}`,
      );
      logger.log(
        'DCR',
        `Recreated objectives_to_operation_plans records count: ${
          records.length || 0
        }`,
      );

      await transaction.commit();
    } catch (error) {
      await transaction.rollback();
      logger.error(
        'Error while running DCR data correction script: 20251106-OBJECTIVES-UPDATE-IN-OP.ts',
      );
      logger.error(error);
      throw error;
    }
  },
};
