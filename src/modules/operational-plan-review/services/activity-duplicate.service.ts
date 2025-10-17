import { Injectable } from '@nestjs/common';
import {
  CompleteDuplicateActivityInfo,
  DuplicateActivityInfo,
  DuplicateActivityPlanInfo,
} from '../types/activity-duplicate.types';
import { ActivityDuplicationGroupRepository } from '@modules/operational-plan-review/activity-duplication-group.repository';
import { OperationPlanRepository } from '@modules/operation-plan/repositories/operation-plan.repository';
import { AppLogger } from '@modules/app-logger/app-logger.service';
import { ActivityDuplicateDetectionService } from '@modules/operational-plan-review/services/activity-duplicate-detection.service';
import { EOperationPlanEntityType } from '@common/enums/operation-plan.enum';
import { Types } from 'mongoose';
import { Unit } from '@common/database/schemas/unit.schema';
import { Activity } from '@common/database/schemas/activity.schema';
import { Programme } from '@common/database/schemas/programme.schema';
import { Initiative } from '@common/database/schemas/initiative.schema';
import { Department } from '@common/database/schemas/department.schema';
import { DivisionRepository } from '@modules/division/division.repository';
import { DepartmentRepository } from '@modules/department/department.repository';
import { Op, where } from 'sequelize';

@Injectable()
export class ActivityDuplicateService {
  constructor(
    private readonly activityDuplicationGroupRepository: ActivityDuplicationGroupRepository,
    private readonly activityDuplicateDetectionService: ActivityDuplicateDetectionService,
    private readonly operationPlanRepository: OperationPlanRepository,
    private readonly divisionRepository: DivisionRepository,
    private readonly departmentRepository: DepartmentRepository,
    private logger: AppLogger,
  ) {}

  async countRelativeOpDuplicates(documentId: string): Promise<number> {
    try {
      const allDuplicatesByDoc =
        await this.activityDuplicationGroupRepository.findGroupsByDocument(
          documentId,
        );
      if (!allDuplicatesByDoc || allDuplicatesByDoc.length === 0) {
        return 0;
      }

      const mainOpStepIds =
        allDuplicatesByDoc.map((record) => record.stepId) || [];

      const processedDuplicates =
        await this.activityDuplicationGroupRepository.findProcessedDuplicates({
          commonGroupIds: allDuplicatesByDoc.map(
            (record) => record.activityDuplicateId,
          ),
          mainOpStepIds,
        });

      if (processedDuplicates?.length > 0) {
        const actualisedDuplicates =
          await this.activityDuplicateDetectionService.findDuplicateActivities(
            documentId,
          );
        return actualisedDuplicates.count;
      }

      const opDuplicates =
        await this.activityDuplicationGroupRepository.findAllRelatedDuplicates({
          commonGroupIds: allDuplicatesByDoc.map(
            (record) => record.activityDuplicateId,
          ),
          mainOpStepIds,
        });

      return opDuplicates?.length > 0 ? opDuplicates?.length : 0;
    } catch (error) {
      this.logger.warn(`Failed to count duplicates for ${documentId}:`, error);
      return 0;
    }
  }

  async findAllDuplicatesByStep(stepId: number, showResolved = false) {
    const directDuplicatedActivityRecords =
      await this.activityDuplicationGroupRepository.findDuplicatesByStepId(
        stepId,
        false,
      );

    if (
      !directDuplicatedActivityRecords ||
      directDuplicatedActivityRecords?.length === 0
    ) {
      this.logger.error('Failed to fetch activityDuplicationGroup by stepId', {
        stepId,
      });

      return {
        rows: [],
        count: 0,
      };
    }

    const relatedDuplicatesIds = directDuplicatedActivityRecords
      .filter((record) => showResolved || !record.isResolved)
      .map((relatedDuplicate) => relatedDuplicate.stepId);

    const preparedDuplicates: Array<{
      _id: number;
      opplanInfo: {
        id: string;
        name: string;
        entityType: string;
        status: string;
      };
      stepsToParse: Array<{
        type: string;
        budget: number;
        description: string;
        item: {
          id: number;
        };
        manpower: Array<{
          id: string;
          firstName: string;
          lastName: string;
          jobTitle: Array<{
            id: string;
            shortName: string;
          }> | null;
        }> | null;
        outcomes: string;
        timeline: number;
        tracking: string;
      }>;
      keyActivityName: string;
      keyActivityId: number;
    }> =
      await this.operationPlanRepository.findStepsByDescriptions(
        relatedDuplicatesIds,
      );

    const duplicates: CompleteDuplicateActivityInfo[] = [];

    // Collect all entity IDs for bulk lookup
    const entityTypeToIdsMap = {
      [EOperationPlanEntityType.DIVISION]: new Set<number>(),
      [EOperationPlanEntityType.DEPARTMENT]: new Set<number>(),
    };

    for (const duplicate of preparedDuplicates) {
      const entityType = duplicate.opplanInfo.entityType;
      // Extract entity ID from opplanInfo if available
      if (
        entityType === EOperationPlanEntityType.DIVISION ||
        entityType === EOperationPlanEntityType.DEPARTMENT
      ) {
        try {
          // Try to get entity ID from operation plan
          const opPlan = await this.operationPlanRepository.findOne(
            duplicate.opplanInfo.id,
          );
          if (opPlan && opPlan?.entityId) {
            entityTypeToIdsMap[entityType].add(opPlan?.entityId);
          }
        } catch (error) {
          this.logger.warn(`Failed to get entity ID for ${entityType}:`, error);
        }
      }
    }

    // Fetch short names for all entities in bulk
    const shortNameMap = new Map<string, string>();

    try {
      // Get division short names
      if (entityTypeToIdsMap[EOperationPlanEntityType.DIVISION].size > 0) {
        const divisionIds = Array.from(
          entityTypeToIdsMap[EOperationPlanEntityType.DIVISION],
        );
        const divisions = await this.divisionRepository.findAll(null, {
          id: {
            [Op.in]: divisionIds,
          },
        });

        divisions.forEach((division) => {
          const key = `${EOperationPlanEntityType.DIVISION}-${division.id}`;
          shortNameMap.set(key, division.shortName);
        });
      }

      // Get department short names
      if (entityTypeToIdsMap[EOperationPlanEntityType.DEPARTMENT].size > 0) {
        const departmentIds = Array.from(
          entityTypeToIdsMap[EOperationPlanEntityType.DEPARTMENT],
        );
        const departments = await this.departmentRepository.findAll(null, {
          id: {
            [Op.in]: departmentIds,
          },
        });

        departments.forEach((department) => {
          const key = `${EOperationPlanEntityType.DEPARTMENT}-${department.id}`;
          shortNameMap.set(key, department.shortName);
        });
      }
    } catch (error) {
      this.logger.error('Failed to fetch entity short names:', error);
    }

    // Process each duplicate and add to the result
    for (const fetchedDuplicate of preparedDuplicates) {
      const description = fetchedDuplicate.stepsToParse.find(
        ({ item }) => item.id === fetchedDuplicate._id,
      ).description;

      const stepInfo: DuplicateActivityInfo = {
        id: fetchedDuplicate._id,
        description,
        keyActivityName: fetchedDuplicate.keyActivityName,
        keyActivityId: fetchedDuplicate.keyActivityId,
      };

      // Get the OP details and entity info
      const opPlan = await this.operationPlanRepository.findOne(
        fetchedDuplicate.opplanInfo.id,
      );
      let entityShortName = '';

      if (opPlan) {
        const entityKey = `${opPlan.entityType}-${opPlan.entityId}`;
        entityShortName = shortNameMap.get(entityKey) || '';
      }

      const opPlanInfo: DuplicateActivityPlanInfo = {
        id: fetchedDuplicate.opplanInfo.id,
        name: fetchedDuplicate.opplanInfo.name,
        entityType: fetchedDuplicate.opplanInfo.entityType,
        status: fetchedDuplicate.opplanInfo.status,
        entityShortName,
      };

      duplicates.push({
        ...stepInfo,
        opPlan: opPlanInfo,
      });
    }

    return {
      rows: duplicates,
      count: duplicates.length,
    };
  }

  async getActivityDuplicateCounts(
    documentId: string,
  ): Promise<Record<number, number>> {
    try {
      return await this.activityDuplicationGroupRepository.findAllActivityDuplicateCounts(
        documentId,
      );
    } catch (error) {
      this.logger.error('Failed to fetch activity duplicate counts', {
        documentId,
        error,
      });
      return {};
    }
  }

  async markActivitiesWithDuplicateCounts(
    entities: Types.Array<
      Unit | Activity | Programme | Initiative | Department
    >,
    documentId: string,
  ): Promise<
    Types.Array<Unit | Activity | Programme | Initiative | Department>
  > {
    try {
      const duplicateCounts = await this.getActivityDuplicateCounts(documentId);

      if (!duplicateCounts || Object.keys(duplicateCounts).length === 0) {
        return entities;
      }

      const markEntity = (entity) => {
        // Check specifically for STEP and ACTIVITY entities and match by their stepId
        if (entity?.type === 'STEP' && entity?.item && entity?.item?.id) {
          const stepId = entity?.item.id;
          // Set duplicatedActivitiesCount to the number of duplicates (if any) or 0
          entity.duplicatedActivitiesCount = duplicateCounts[stepId]
            ? duplicateCounts[stepId]
            : 0;
        } else if (
          // entity?.type === EOperationPlanSubsectionEntityType.ACTIVITY &&
          entity?.children &&
          Array.isArray(entity?.children)
        ) {
          // Recursively process children
          entity.children = entity.children.map((child) => markEntity(child));
        }

        return entity;
      };

      return entities.map((entity) => markEntity(entity)) as Types.Array<
        Unit | Activity | Programme | Initiative | Department
      >;
    } catch (error) {
      this.logger.error('Failed to mark steps with duplicate counts', {
        documentId,
        error,
      });
      return entities;
    }
  }
}
