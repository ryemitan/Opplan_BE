import { EAssessmentLevelIdObjective } from '@common/enums/assessment-level.enum';
import { DepartmentRepository } from '@modules/department/department.repository';
import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Transaction } from 'sequelize';
import { UpdateObjectiveDto } from './dto/update/update-objective.dto';
import { UserRole } from '@common/database/models/user-role.model';
import { CreateObjectiveTier1Dto } from '@modules/objective/dto/create/create-objective-tier-1.dto';
import { CreateObjectiveTier175Dto } from '@modules/objective/dto/create/create-objective-tier-1-75.dto';
import { CreateObjectiveTier2Dto } from '@modules/objective/dto/create/create-objective-tier-2.dto';
import { ERole } from '@modules/user-role/enums/role.enum';
import { EUserAssignment } from '@modules/user/enums/user-assignment.enum';
import { DivisionService } from '@modules/division/division.service';
import { ObjectiveRepository } from '@modules/objective/repositories/objective.repository';
import { CreateObjectiveDto } from '@modules/objective/dto/create/create-objective.dto';
import { PaginationOutputEntity } from '@common/entities/pagination-output.entity';
import {
  ObjectiveBriefDto,
  ObjectiveEntity,
} from '@modules/objective/entities/objective.entity';
import { ObjectivesFilterDto } from '@modules/objective/dto/objectives-filter.dto';
import { DepartmentService } from '@modules/department/department.service';
import { OBJECTIVE_ERROR_VOCABULARY } from '@common/error-vocabularies/objective.error.vocabulary';
import {
  IDbObjective,
  ObjectiveForObjectivesActivitiesHierarchy,
  ObjectivNameLookupPayload,
} from '@modules/objective/interfaces/db-objective.interface';
import { UpdateObjectiveTier1Dto } from '@modules/objective/dto/update/create-objective-tier-1.dto';
import { GetObjectiveListDto } from '@modules/objective/dto/get.objective.list.dto';
import { EOperationPlanEntityType } from '@common/enums/operation-plan.enum';
import { ObjectivesToOperationPlansRepository } from '@modules/objective/repositories/objectives-to-operation-plans.repository';
import { Objective } from '@common/database/models/objective.model';
import { OperationPlanComponentService } from '@modules/operation-plan-components/operation-plan-component.service';
import { GetObjectiveByTierDto } from './dto/get.objective.by-tier.dto';

@Injectable()
export class ObjectiveService {
  constructor(
    private objectiveRepository: ObjectiveRepository,
    private divisionService: DivisionService,
    private departmentService: DepartmentService,
    private readonly departmentRepository: DepartmentRepository,
    private readonly objectivesToOperationPlansRepository: ObjectivesToOperationPlansRepository,
    private readonly operationPlanComponentService: OperationPlanComponentService,
  ) {}

  async findManyByIds(ids: number[]) {
    return this.objectiveRepository.findAllByIds(ids);
  }

  async findManyByDepartmentId(
    dto: GetObjectiveByTierDto,
    userRoles: UserRole[],
  ): Promise<PaginationOutputEntity<ObjectiveBriefDto>> {
    const { entityId: departmentId } = dto;
    const isExecutiveOrPlatformAdmin =
      this.checkIfExecutiveOrPlatformAdministrator(userRoles);

    if (isExecutiveOrPlatformAdmin) {
      return await this.objectiveRepository
        .findObjectivesByDepartmentId(dto)
        .then(({ count, rows }) => ({
          count,
          rows: rows.map((row) => ObjectiveBriefDto.fromDbObjective(row)),
        }));
    } else {
      const allowedDepartmentIds =
        await this.getAllowedDepartmentIds(userRoles);
      if (!allowedDepartmentIds.has(departmentId)) {
        throw new ForbiddenException(
          OBJECTIVE_ERROR_VOCABULARY.NOT_ALLOWED_TO_ACCESS_OBJECTIVE.message,
        );
      }
      return await this.objectiveRepository
        .findObjectivesByDepartmentId(dto)
        .then(({ count, rows }) => ({
          count,
          rows: rows.map((row) => ObjectiveBriefDto.fromDbObjective(row)),
        }));
    }
  }

  async findManyByDivisionId(
    dto: GetObjectiveByTierDto,
    userRoles: UserRole[],
  ): Promise<PaginationOutputEntity<ObjectiveBriefDto>> {
    const { entityId: divisionId } = dto;
    const isExecutiveOrPlatformAdmin =
      this.checkIfExecutiveOrPlatformAdministrator(userRoles);

    if (isExecutiveOrPlatformAdmin) {
      return await this.objectiveRepository
        .findObjectivesByDivisionId(dto)
        .then(({ count, rows }) => ({
          count,
          rows: rows.map((row) => ObjectiveBriefDto.fromDbObjective(row)),
        }));
    } else {
      const directDivs = this.getAllowedDivisionIds(userRoles);
      const deptDivs =
        await this.getAllowedDivisionIdsFromAllowedDepartmentIds(userRoles);
      const allowedDivisionIds = new Set([...directDivs, ...deptDivs]);

      if (!allowedDivisionIds.has(divisionId)) {
        throw new ForbiddenException(
          OBJECTIVE_ERROR_VOCABULARY.NOT_ALLOWED_TO_ACCESS_OBJECTIVE.message,
        );
      }
      return await this.objectiveRepository
        .findObjectivesByDivisionId(dto)
        .then(({ count, rows }) => ({
          count,
          rows: rows.map((row) => ObjectiveBriefDto.fromDbObjective(row)),
        }));
    }
  }

  async findManyByTierId(
    dto: GetObjectiveByTierDto,
    tierId: EAssessmentLevelIdObjective,
    userRoles: UserRole[],
  ): Promise<PaginationOutputEntity<ObjectiveBriefDto>> {
    const isExecutiveOrPlatformAdmin =
      this.checkIfExecutiveOrPlatformAdministrator(userRoles);

    if (isExecutiveOrPlatformAdmin) {
      return await this.objectiveRepository
        .findManyBrief(tierId, dto)
        .then(({ count, rows }) => ({
          count,
          rows: rows.map((row) => ObjectiveBriefDto.fromDbObjective(row)),
        }));
    } else {
      let allowedEntities: Set<number>;
      let entityFilter = {} as { [x: string]: number[] };
      switch (tierId) {
        case EAssessmentLevelIdObjective.TIER_175:
          allowedEntities = this.getAllowedDivisionIds(userRoles);
          entityFilter = { divisionIds: [...allowedEntities] };
          break;
        case EAssessmentLevelIdObjective.TIER_2:
          allowedEntities = await this.getAllowedDepartmentIds(userRoles);
          entityFilter = { departmentIds: [...allowedEntities] };
          break;
        case EAssessmentLevelIdObjective.TIER_1:
          const isDivisionLevelManagement =
            this.checkIfDivisionLevelManagement(userRoles);
          const isDepartmentLevelManagement =
            this.checkIfDepartmentLevelManagement(userRoles);
          const isStandaLoneDepartment =
            await this.checkIfStandaloneDepartmentByUserRole(userRoles);

          if (
            isDivisionLevelManagement ||
            (isDepartmentLevelManagement && isStandaLoneDepartment)
          ) {
            return await this.objectiveRepository
              .findManyBrief(tierId, dto)
              .then(({ count, rows }) => ({
                count,
                rows: rows.map((row) => ObjectiveBriefDto.fromDbObjective(row)),
              }));
          } else {
            return { rows: [], count: 0 };
          }
        default:
          throw new BadRequestException(
            OBJECTIVE_ERROR_VOCABULARY.UNKNOWN_TIER_ID.message,
          );
      }

      return await this.objectiveRepository
        .findManyBrief(tierId, dto, entityFilter)
        .then(({ count, rows }) => ({
          count,
          rows: rows.map((row) => ObjectiveBriefDto.fromDbObjective(row)),
        }));
    }
  }

  async assignObjectiveToOP(
    objectiveIds: number[],
    operationPlanId: string,
    transaction?: Transaction,
  ) {
    const data = objectiveIds.map((objectiveId) => {
      return {
        objectiveId,
        operationPlanId,
      };
    });

    const objectivesInDb = await this.findManyByIds(objectiveIds);
    if (objectivesInDb.length === objectiveIds.length) {
      await this.objectivesToOperationPlansRepository.bulkCreate(
        data,
        transaction,
      );
    } else {
      const objectives =
        await this.objectiveRepository.findAllByIds(objectiveIds);
      const objectivesToAdd = objectives.map((objective) => ({
        operationPlanId,
        objectiveId: objective.id,
      }));

      await this.objectivesToOperationPlansRepository.bulkCreate(
        objectivesToAdd,
        transaction,
      );
    }
  }

  async updateObjective(id: number, updateObjectiveDto: UpdateObjectiveDto) {
    const { tierId, name, divisionId, departmentId, parentIds } =
      updateObjectiveDto;

    const objective = await this.objectiveRepository.findById(id);

    if (!objective) {
      throw new BadRequestException(OBJECTIVE_ERROR_VOCABULARY.NOT_FOUND);
    }

    if (objective?.tierId && objective?.tierId !== tierId) {
      const hasChildren = await this.objectiveRepository.hasChildren(id);
      if (hasChildren) {
        throw new BadRequestException(
          OBJECTIVE_ERROR_VOCABULARY.OBJECTIVE_CAN_NOT_BE_EDITED_HAS_CHILDREN,
        );
      }
    }

    // @TODO: Refactor this to check for one department or division only
    const objectiveInOPs =
      await this.objectivesToOperationPlansRepository.findAllCombinationsByObjectiveId(
        id,
      );

    if (objectiveInOPs.length) {
      const objectiveDepartmentIds = objective.departments.map(
        (department) => department.id,
      );
      const objectiveDivisionIds = objective.divisions.map(
        (division) => division.id,
      );

      if (
        objective.tierId !== tierId ||
        (objectiveDepartmentIds.length &&
          !objectiveDepartmentIds.every((objectiveId) =>
            [departmentId].includes(objectiveId),
          )) ||
        (objectiveDivisionIds.length &&
          !objectiveDivisionIds.every((objectiveId) =>
            [divisionId].includes(objectiveId),
          ))
      ) {
        throw new BadRequestException(
          OBJECTIVE_ERROR_VOCABULARY.OBJECTIVE_CAN_NOT_BE_UPDATED,
        );
      }
    }

    if (tierId === EAssessmentLevelIdObjective.TIER_1) {
      return this.updateTier1(id, new CreateObjectiveTier1Dto(name), objective);
    }

    if (tierId === EAssessmentLevelIdObjective.TIER_175) {
      if (!divisionId) {
        throw new BadRequestException(
          OBJECTIVE_ERROR_VOCABULARY.DIVISION_ID_SHOULD_BE_SET_FOR_TIER_1_75.message,
        );
      }

      if (!parentIds?.length) {
        throw new BadRequestException(
          OBJECTIVE_ERROR_VOCABULARY.PARENT_IDS_SHOULD_BE_SET_FOR_TIER_1_75.message,
        );
      }

      if (divisionId && parentIds?.length) {
        return this.updateTier175(
          id,
          new CreateObjectiveTier175Dto(name, divisionId, parentIds),
          objective,
        );
      }
    }

    if (tierId === EAssessmentLevelIdObjective.TIER_2) {
      if (!departmentId) {
        throw new BadRequestException(
          OBJECTIVE_ERROR_VOCABULARY.DEPARTMENT_ID_SHOULD_BE_SET_FOR_TIER_2.message,
        );
      }

      if (!parentIds?.length) {
        throw new BadRequestException(
          OBJECTIVE_ERROR_VOCABULARY.PARENT_IDS_SHOULD_BE_SET_FOR_TIER_2.message,
        );
      }

      if (departmentId && parentIds?.length) {
        return this.updateTier2(
          id,
          new CreateObjectiveTier2Dto(name, departmentId, parentIds),
          objective,
        );
      }
    }

    throw new BadRequestException(
      OBJECTIVE_ERROR_VOCABULARY.UNKNOWN_TIER_ID.message,
    );
  }

  async unAssignObjectiveFromOP(
    operationPlanId: string,
    objectiveIdsArr?: number[],
    transaction?: Transaction,
  ) {
    await this.objectivesToOperationPlansRepository.unassignObjectiveFromOP(
      operationPlanId,
      objectiveIdsArr,
      transaction,
    );
  }

  async checkIsObjectiveAssignedToOP(
    objectiveId: number,
    transaction?: Transaction,
  ) {
    const assignedObjective =
      await this.objectivesToOperationPlansRepository.findOneById(
        objectiveId,
        transaction,
      );

    return !!assignedObjective;
  }

  async createTier1(dto: CreateObjectiveTier1Dto): Promise<void> {
    await this.validateNameUniqueForCreate({
      name: dto.name,
      entityAssessmentLevel: EAssessmentLevelIdObjective.TIER_1,
    });
    await this.objectiveRepository.create(CreateObjectiveDto.fromTier1Dto(dto));
  }

  async createTier175(dto: CreateObjectiveTier175Dto): Promise<void> {
    const { divisionId, name, parentIds } = dto;
    const objectiveTier = EAssessmentLevelIdObjective.TIER_175;

    await this.validateNameUniqueForCreate({
      name,
      entityAssessmentLevel: objectiveTier,
      entityId: divisionId,
    });
    await this.validateDivisionExistence([divisionId]);
    await this.validateParents(parentIds, objectiveTier);

    await this.objectiveRepository.create(
      CreateObjectiveDto.fromTier175Dto(dto),
    );
  }

  async createTier2(dto: CreateObjectiveTier2Dto): Promise<void> {
    const { departmentId, name, parentIds } = dto;
    const objectiveTier = EAssessmentLevelIdObjective.TIER_2;

    await this.validateNameUniqueForCreate({
      name,
      entityAssessmentLevel: objectiveTier,
      entityId: departmentId,
    });

    await this.validateDepartmentsExistence([departmentId]);
    await this.validateParents(parentIds, objectiveTier, departmentId);

    await this.objectiveRepository.create(CreateObjectiveDto.fromTier2Dto(dto));
  }

  async findAllWithoutRestrictions(
    entityFilter: ObjectivesFilterDto,
    assessmentLevelId?: number,
  ) {
    return this.objectiveRepository
      .findMany(entityFilter, assessmentLevelId)
      .then(({ count, rows }) => ({
        count,
        rows: rows.map((row) => ObjectiveEntity.fromDbObjective(row)),
      }));
  }

  async findMany(
    filter: GetObjectiveListDto,
    userRoles: UserRole[],
  ): Promise<PaginationOutputEntity<ObjectiveEntity>> {
    const isExecutiveOrPlatformAdmin =
      this.checkIfExecutiveOrPlatformAdministrator(userRoles);

    const entityFilter: ObjectivesFilterDto = { ...filter };

    if (filter.entityType) {
      switch (filter.entityType) {
        case EOperationPlanEntityType.DIVISION:
          entityFilter.divisionIds = [filter.entityId];
          break;
        case EOperationPlanEntityType.DEPARTMENT:
          entityFilter.departmentIds = [filter.entityId];
          break;
        default:
          break;
      }
    }

    if (isExecutiveOrPlatformAdmin) {
      return this.findAllWithoutRestrictions(entityFilter);
    }
    let repositoryFilter: ObjectivesFilterDto;
    const personalAssistant = await this.isJustPersonalAssistant(userRoles);

    if (personalAssistant.isPersonalAssistant) {
      repositoryFilter = {
        ...filter,
        divisionIds: [...personalAssistant.divisionIds],
        childDepartmentIds: [...personalAssistant.childDepartmentIds],
        departmentIds: [...personalAssistant.departmentIds],
        isPersonalAssistant: true,
      };
    } else {
      const [allowedDivisionIds, allowedDepartmentIds] = await Promise.all([
        this.getAllowedDivisionIds(userRoles),
        this.getAllowedDepartmentIds(userRoles),
      ]);

      repositoryFilter = {
        ...filter,
        divisionIds: [...allowedDivisionIds],
        departmentIds: [...allowedDepartmentIds],
        isPersonalAssistant: false,
      };
    }

    if (filter.entityType) {
      switch (filter.entityType) {
        case EOperationPlanEntityType.DIVISION:
          if (
            !Array.from(repositoryFilter.divisionIds).includes(filter.entityId)
          ) {
            return {
              rows: [],
              count: 0,
            };
          }
          repositoryFilter.divisionIds = [filter.entityId];
          break;
        case EOperationPlanEntityType.DEPARTMENT:
          if (
            !Array.from(repositoryFilter.departmentIds).includes(
              filter.entityId,
            )
          ) {
            return {
              rows: [],
              count: 0,
            };
          }
          repositoryFilter.departmentIds = [filter.entityId];
          break;
        default:
          break;
      }
    }

    return await this.objectiveRepository
      .findMany(repositoryFilter)
      .then(({ count, rows }) => ({
        count,
        rows: rows.map((row) => ObjectiveEntity.fromDbObjective(row)),
      }));
  }

  async findOne(id: number, userRoles: UserRole[]): Promise<IDbObjective> {
    await this.checkAccessToObjective(id, userRoles);

    const foundObjective = await this.objectiveRepository.findOne(id);

    if (!foundObjective) {
      throw new NotFoundException(OBJECTIVE_ERROR_VOCABULARY.NOT_FOUND.message);
    }

    const opTitles: string[] = [];
    if (foundObjective.objectivesToOperationPlans.length) {
      opTitles.push(
        ...(await this.operationPlanComponentService.getOPTitlesByIds(
          foundObjective.objectivesToOperationPlans.map(
            (objectiveToOP) => objectiveToOP.operationPlanId,
          ),
        )),
      );
    }

    return {
      ...foundObjective,
      hasAnOpPlan: !!opTitles.length,
      opTitles,
    };
  }

  async updateObjectiveInOP(
    dto:
      | UpdateObjectiveTier1Dto
      | CreateObjectiveTier175Dto
      | CreateObjectiveTier2Dto,
    objective: Objective,
  ) {
    if (dto.name && objective.name !== dto.name) {
      const objectiveInOP =
        await this.objectivesToOperationPlansRepository.findAllCombinationsByObjectiveId(
          objective.id,
        );

      if (objectiveInOP.length) {
        const updatedObjective = await this.objectiveRepository.findById(
          objective.id,
        );
        await this.operationPlanComponentService.updateOPObjective(
          objectiveInOP,
          updatedObjective,
        );
      }
    }
  }

  async updateTier1(
    id: number,
    dto: UpdateObjectiveTier1Dto,
    objective: Objective,
  ): Promise<void> {
    await this.validateNameUniqueForUpdate({
      name: dto.name,
      entityAssessmentLevel: EAssessmentLevelIdObjective.TIER_1,
      id,
    });
    await this.objectiveRepository.update(
      id,
      UpdateObjectiveDto.fromTier1Dto(dto),
    );

    // @TODO: Refactor if needed in AOP-3335
    await this.updateObjectiveInOP(dto, objective);
  }

  async updateTier175(
    id: number,
    dto: CreateObjectiveTier175Dto,
    objective: Objective,
  ): Promise<void> {
    const { divisionId, name, parentIds } = dto;
    const objectiveTier = EAssessmentLevelIdObjective.TIER_175;

    await this.validateNameUniqueForUpdate({
      name,
      entityAssessmentLevel: objectiveTier,
      entityId: divisionId,
      id,
    });
    await this.validateDivisionExistence([divisionId]);
    await this.validateParents(parentIds, objectiveTier);

    await this.objectiveRepository.update(
      id,
      UpdateObjectiveDto.fromTier175Dto(dto),
    );

    // @TODO: Refactor if needed in AOP-3335
    await this.updateObjectiveInOP(dto, objective);
  }

  async updateTier2(
    id: number,
    dto: CreateObjectiveTier2Dto,
    objective: Objective,
  ): Promise<void> {
    const { departmentId, name, parentIds } = dto;
    const objectiveTier = EAssessmentLevelIdObjective.TIER_2;

    await this.validateNameUniqueForUpdate({
      name,
      entityAssessmentLevel: objectiveTier,
      entityId: departmentId,
      id,
    });
    await this.validateDepartmentsExistence([departmentId]);
    await this.validateParents(parentIds, objectiveTier, departmentId);

    await this.objectiveRepository.update(
      id,
      UpdateObjectiveDto.fromTier2Dto(dto),
    );

    // @TODO: Refactor if needed in AOP-3335
    await this.updateObjectiveInOP(dto, objective);
  }

  async delete(id: number, userRoles: UserRole[]): Promise<void> {
    // Check if exists
    await this.findOne(id, userRoles);

    const isAssigned = await this.checkIsObjectiveAssignedToOP(id);
    if (isAssigned) {
      throw new BadRequestException(
        OBJECTIVE_ERROR_VOCABULARY.OBJECTIVE_CAN_NOT_BE_DELETED,
      );
    }
    const hasChildren = await this.objectiveRepository.hasChildren(id);
    if (hasChildren) {
      throw new BadRequestException(
        OBJECTIVE_ERROR_VOCABULARY.OBJECTIVE_CAN_NOT_BE_EDITED_HAS_CHILDREN,
      );
    }

    await this.objectiveRepository.delete(id);
  }

  private async checkAccessToObjective(
    id: number,
    userRoles: UserRole[],
  ): Promise<boolean> {
    const isExecutiveOrPlatformAdmin =
      this.checkIfExecutiveOrPlatformAdministrator(userRoles);

    if (!isExecutiveOrPlatformAdmin) {
      const [allowedDivisionIds, allowedDepartmentIds] = await Promise.all([
        this.getAllowedDivisionIds(userRoles),
        this.getAllowedDepartmentIds(userRoles),
      ]);
      const objectiveIds =
        await this.objectiveRepository.getObjectiveIdsByDivisionsAndDepartments(
          [...allowedDivisionIds],
          [...allowedDepartmentIds],
        );

      if (!objectiveIds.includes(id)) {
        throw new ForbiddenException(
          OBJECTIVE_ERROR_VOCABULARY.NOT_ALLOWED_TO_ACCESS_OBJECTIVE.message,
        );
      }
    }

    return true;
  }

  private checkIfExecutiveOrPlatformAdministrator(
    userRoles: UserRole[],
  ): boolean {
    return userRoles.some(({ role }) =>
      [
        ERole.PLATFORM_ADMINISTRATOR,
        ERole.EXECUTIVE,
        ERole.DELEGATED_AUTHORITY,
      ].includes(role),
    );
  }

  private checkIfDivisionLevelManagement(userRoles: UserRole[]): boolean {
    return userRoles.some(
      ({ role, roleAssignments }) =>
        [ERole.MANAGING_DIRECTOR, ERole.DIVISION_ADMINISTRATOR].includes(
          role,
        ) ||
        (role === ERole.PERSONAL_ASSISTANT &&
          roleAssignments.some(
            (a) => a.entityType === EUserAssignment.DIVISION,
          )),
    );
  }

  private checkIfDepartmentLevelManagement(userRoles: UserRole[]): boolean {
    return userRoles.some(
      ({ role, roleAssignments }) =>
        [
          ERole.HEAD_OF_DEPARTMENT_OR_MANAGEMENT_UNIT,
          ERole.DEPARTMENT_ADMINISTRATOR,
        ].includes(role) ||
        (role === ERole.PERSONAL_ASSISTANT &&
          roleAssignments.some(
            (a) => a.entityType === EUserAssignment.DEPARTMENT,
          )),
    );
  }

  private async validateNameUniqueForCreate(
    payload: ObjectivNameLookupPayload,
  ): Promise<boolean> {
    const foundByName = await this.objectiveRepository.findIdByName(payload);

    // Name uniqueness check
    if (foundByName) {
      throw new BadRequestException(
        OBJECTIVE_ERROR_VOCABULARY.NAME_IS_NOT_UNIQUE.message,
      );
    }

    return true;
  }

  private async validateNameUniqueForUpdate(
    payload: ObjectivNameLookupPayload,
  ): Promise<boolean> {
    const { id } = payload;
    const foundByName = await this.objectiveRepository.findIdByName(payload);

    // Name uniqueness check
    if (foundByName && foundByName.id !== id) {
      throw new BadRequestException(
        OBJECTIVE_ERROR_VOCABULARY.NAME_IS_NOT_UNIQUE.message,
      );
    }

    return true;
  }

  private async validateDivisionExistence(
    divisionIds: number[],
  ): Promise<boolean> {
    const foundDivisionsCount =
      await this.divisionService.countByIds(divisionIds);

    // Check if all mentioned divisions exist
    if (foundDivisionsCount < divisionIds.length) {
      throw new BadRequestException(
        OBJECTIVE_ERROR_VOCABULARY.SOME_DIVISIONS_NOT_EXISTS.message,
      );
    }

    return true;
  }

  private async validateDepartmentsExistence(
    departmentIds: number[],
  ): Promise<boolean> {
    const foundDepartmentsCount =
      await this.departmentService.countByIds(departmentIds);

    // Check if all mentioned divisions exist
    if (foundDepartmentsCount < departmentIds.length) {
      throw new BadRequestException(
        OBJECTIVE_ERROR_VOCABULARY.SOME_DIVISIONS_NOT_EXISTS.message,
      );
    }

    return true;
  }

  private getAllowedDivisionIds(userRoles: UserRole[]): Set<number> {
    const allowedDivisionIds = new Set<number>();

    for (const { role, roleAssignments } of userRoles) {
      if (
        role === ERole.MANAGING_DIRECTOR ||
        role === ERole.DIVISION_ADMINISTRATOR ||
        role === ERole.PERSONAL_ASSISTANT
      ) {
        for (const roleAssignment of roleAssignments) {
          if (roleAssignment.entityType === EUserAssignment.DIVISION) {
            allowedDivisionIds.add(roleAssignment.entityId);
          }
        }
      }
    }

    return allowedDivisionIds;
  }

  private async isJustPersonalAssistant(userRoles: UserRole[]) {
    if (userRoles.length === 2) {
      const personalAssistant = userRoles.find(
        (userRole) => userRole.role === ERole.PERSONAL_ASSISTANT,
      );
      const standardUser = userRoles.find(
        (userRoles) => userRoles.role === ERole.STANDARD_USER,
      );

      if (personalAssistant && standardUser) {
        const divisionIds = personalAssistant.roleAssignments
          .map((assignment) => {
            if (assignment.entityType === EUserAssignment.DIVISION) {
              return assignment.entityId;
            }
          })
          .filter((item) => item);

        const childDepartmentIds: number[] = [];

        if (divisionIds.length) {
          const childDivDepartmentIds =
            await this.departmentService.getDepartmentIdsByDivisionIdsArr(
              divisionIds,
            );

          if (childDivDepartmentIds.length) {
            childDepartmentIds.push(...childDivDepartmentIds);
          }
        }

        return {
          isPersonalAssistant: true,
          divisionIds,
          childDepartmentIds,
          departmentIds: personalAssistant.roleAssignments
            .map((assignment) => {
              if (assignment.entityType === EUserAssignment.DEPARTMENT) {
                return assignment.entityId;
              }
            })
            .filter((item) => item),
        };
      }
    }

    return {
      isPersonalAssistant: false,
      divisionIds: [],
      departmentIds: [],
      childDepartmentIds: [],
    };
  }

  private async getAllowedDepartmentIds(
    userRoles: UserRole[],
  ): Promise<Set<number>> {
    const allowedDepartmentIds = new Set<number>();

    for (const { role, roleAssignments } of userRoles) {
      if (
        [
          ERole.HEAD_OF_DEPARTMENT_OR_MANAGEMENT_UNIT,
          ERole.DEPARTMENT_ADMINISTRATOR,
          ERole.PERSONAL_ASSISTANT,
        ].includes(role)
      ) {
        for (const { entityType, entityId } of roleAssignments) {
          if (entityType === EUserAssignment.DEPARTMENT) {
            allowedDepartmentIds.add(entityId);
          }
        }
      }
    }

    const allowedDivisionIds: number[] = [
      ...this.getAllowedDivisionIds(userRoles),
    ];

    if (allowedDivisionIds.length) {
      await this.getAllowedDepartmentIdsFromAllowedDivisionIds(
        allowedDivisionIds,
      ).then((departmentIds) =>
        departmentIds.forEach((departmentId) =>
          allowedDepartmentIds.add(departmentId),
        ),
      );
    }

    return allowedDepartmentIds;
  }

  private async getAllowedDepartmentIdsFromAllowedDivisionIds(
    divisionIds: number[],
  ): Promise<number[]> {
    return await this.divisionService.findAllDepartmentIdsForDivisions(
      divisionIds,
    );
  }

  private async getAllowedDivisionIdsFromAllowedDepartmentIds(
    userRoles: UserRole[],
  ): Promise<Set<number>> {
    const departmentIds = userRoles.flatMap((r) => {
      if (
        [
          ERole.HEAD_OF_DEPARTMENT_OR_MANAGEMENT_UNIT,
          ERole.DEPARTMENT_ADMINISTRATOR,
          ERole.PERSONAL_ASSISTANT,
        ].includes(r.role)
      ) {
        return r.roleAssignments
          .filter(
            (assignment) =>
              assignment.entityType === EUserAssignment.DEPARTMENT,
          )
          .map((assignment) => assignment.entityId);
      }
      return [];
    });

    const divisionIds =
      await this.departmentService.findAllDivisionIdsForDepartments(
        departmentIds,
      );
    return new Set(divisionIds);
  }

  private async checkIfStandaloneDepartmentByUserRole(
    userRoles: UserRole[],
  ): Promise<boolean> {
    const departmentIds = this.getDepartmentIdsFromUserRoles(userRoles);
    if (!departmentIds.length) {
      return false;
    }

    const departments =
      await this.departmentRepository.findStandAloneDepartmentsByIds(
        departmentIds,
      );

    return departments?.length > 0 ? true : false;
  }

  private getDepartmentIdsFromUserRoles(userRoles: UserRole[]): number[] {
    return userRoles.flatMap((r) => {
      if (
        [
          ERole.HEAD_OF_DEPARTMENT_OR_MANAGEMENT_UNIT,
          ERole.DEPARTMENT_ADMINISTRATOR,
          ERole.PERSONAL_ASSISTANT,
        ].includes(r.role)
      ) {
        return r.roleAssignments
          .filter(
            (assignment) =>
              assignment.entityType === EUserAssignment.DEPARTMENT,
          )
          .map((assignment) => assignment.entityId);
      }
      return [];
    });
  }

  private async validateParents(
    parentIds: number[],
    objectiveTier:
      | EAssessmentLevelIdObjective.TIER_175
      | EAssessmentLevelIdObjective.TIER_2,
    departmentId?: number,
  ): Promise<boolean> {
    const newParentObjectives =
      await this.objectiveRepository.findAllByIds(parentIds);

    if (!newParentObjectives?.length) {
      throw new BadRequestException(
        OBJECTIVE_ERROR_VOCABULARY.PARENT_IDS_ARE_NOT_VALID.message,
      );
    }

    // Validate tiers hierarchy
    newParentObjectives.forEach((parentObjective) => {
      if (parentObjective.tierId >= objectiveTier) {
        throw new BadRequestException(
          OBJECTIVE_ERROR_VOCABULARY.PARENT_IDS_ARE_NOT_VALID.message,
        );
      }
    });

    // Validation rules for Tier 1.75 objectives:
    // can select parent(-s) from Tier 1 Objectives
    if (objectiveTier === EAssessmentLevelIdObjective.TIER_175) {
      newParentObjectives.forEach((parentObjective) => {
        if (parentObjective.tierId !== EAssessmentLevelIdObjective.TIER_1) {
          throw new BadRequestException(
            OBJECTIVE_ERROR_VOCABULARY.PARENT_IDS_ARE_NOT_VALID.message,
          );
        }
      });
    }

    // Validation rules for Tier 2 objectives:
    // If Department reports to a Division - can select parent(-s) from Tier 1.75 Objectives of parent Division
    // If Department doesn’t report to a Division - can select parent(-s) from Tier 1 Objectives
    if (objectiveTier === EAssessmentLevelIdObjective.TIER_2 && departmentId) {
      const department = await this.departmentRepository.findOne(departmentId);
      if (department?.divisionId) {
        const divisionObjectives =
          await this.objectiveRepository.findObjectivesIdsByDivisionId(
            department.divisionId,
          );
        newParentObjectives.forEach((parentObjective) => {
          if (!divisionObjectives.includes(parentObjective.id)) {
            throw new BadRequestException(
              OBJECTIVE_ERROR_VOCABULARY.PARENT_IDS_ARE_NOT_VALID.message,
            );
          }
        });
      } else if (department?.clusterId) {
        newParentObjectives.forEach((parentObjective) => {
          if (parentObjective.tierId !== EAssessmentLevelIdObjective.TIER_1) {
            throw new BadRequestException(
              OBJECTIVE_ERROR_VOCABULARY.PARENT_IDS_ARE_NOT_VALID.message,
            );
          }
        });
      }
    }

    return true;
  }

  public async getObjectivesHierarchyFromBottomToTop(
    objectiveIds: number[],
    transaction?: Transaction,
  ): Promise<ObjectiveForObjectivesActivitiesHierarchy[]> {
    const direction = 'up';
    return this.objectiveRepository.getObjectivesHierarchy(
      objectiveIds,
      direction,
      transaction,
    );
  }
}
