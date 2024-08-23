import { EOperationPlanStatus } from '@modules/operation-plan/enums/operation-plan-status.enum';
import {
  BadRequestException,
  ForbiddenException,
  forwardRef,
  HttpException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { OperationPlanRepository } from '@modules/operation-plan/repositories/operation-plan.repository';
import { ManipulateOperationPlanDto } from '@modules/operation-plan/dto/manipulate-operation-plan.dto';
import { DepartmentService } from '@modules/department/department.service';
import { DivisionService } from '@modules/division/division.service';
import {
  EOperationPlanEntityType,
  ESectionContentType,
} from '@common/enums/operation-plan.enum';
import { OPERATION_PLAN_ERROR_VOCABULARY } from '@common/error-vocabularies/operation-plan.error.vocabulary';
import { OperationPlan } from '@common/database/schemas/operation-plan.schema';
import { TDepartmentResponse } from '@common/types/department.types';
import { TDivisionResponse } from '@common/types/division.types';
import { User } from '@common/database/models/user.model';
import { ERole } from '@modules/user-role/enums/role.enum';
import { EUserAssignment } from '@modules/user/enums/user-assignment.enum';
import { EPermissionAction } from '@common/enums/permission-action.enum';
import { CreateOperationPlanDto } from '@modules/operation-plan/dto/create-operation-plan.dto';
import { OperationalPlanReviewService } from '@modules/operational-plan-review/operational-plan-review.service';
import { UserService } from '@modules/user/user.service';
import { GetOperationPlanListDto } from '@modules/operation-plan/dto/get-operation-plan-list.dto';
import { FileService } from '@modules/file/file.service';
import { OperationPlanImageRepository } from '@modules/operation-plan/repositories/operation-plan-image.repository';
import { OperationPlanImage } from '@common/database/schemas/operation-plan-image.schema';
import { Table } from '@common/database/schemas/table.schema';
import {
  createDescriptionObject,
  createIncludedChildrenStyles,
  createSubsectionObject,
} from '@common/helpers/op.helper';
import { IOPEntityIds } from '@common/interfaces/operation-plan.interface';
import { UserRole } from '@common/database/models/user-role.model';
import { RoleAssignment } from '@common/database/models/role-assignment.model';
import { Cron } from '@nestjs/schedule';
import { cloneDeep } from 'lodash';
import puppeteer from 'puppeteer';
import { EDepartmentType } from '@common/enums/department';

@Injectable()
export class OperationPlanService {
  constructor(
    @Inject(forwardRef(() => OperationalPlanReviewService))
    private operationalPlanReviewService: OperationalPlanReviewService,
    private readonly operationPlanRepository: OperationPlanRepository,
    private readonly operationPlanImageRepository: OperationPlanImageRepository,
    private readonly departmentService: DepartmentService,
    private readonly divisionService: DivisionService,
    private readonly userService: UserService,
    private readonly fileService: FileService,
  ) {}

  async roleGroupPermissions(
    action: EPermissionAction,
    role: UserRole,
    opPlanStatuses: EOperationPlanStatus[],
    checkDepartments = true,
  ) {
    const departmentIds: number[] = [];
    const divisionIds: number[] = [];
    for (const assignment of role.roleAssignments) {
      switch (action) {
        case EPermissionAction.CREATE:
        case EPermissionAction.VIEW:
          if (assignment.entityType === EUserAssignment.DEPARTMENT) {
            await this.processDepartmentAssignment(
              assignment,
              departmentIds,
              divisionIds,
              opPlanStatuses,
            );
          } else if (
            assignment.entityType === EUserAssignment.DIVISION &&
            checkDepartments
          ) {
            await this.processDivisionAssignment(
              assignment,
              departmentIds,
              divisionIds,
              role.role,
              action,
            );
          }
          break;
        case EPermissionAction.UPDATE:
          if (assignment.entityType === EUserAssignment.DEPARTMENT) {
            await this.processDepartmentAssignment(
              assignment,
              departmentIds,
              divisionIds,
              opPlanStatuses,
            );
          } else if (assignment.entityType === EUserAssignment.DIVISION) {
            await this.processDivisionAssignment(
              assignment,
              departmentIds,
              divisionIds,
              role.role,
              EPermissionAction.UPDATE,
            );
          }
          break;
        default:
          break;
      }
    }

    return { departmentIds, divisionIds };
  }

  async processDepartmentAssignment(
    assignment: RoleAssignment,
    departmentIds: number[],
    divisionIds: number[],
    opPlanStatuses: EOperationPlanStatus[],
  ) {
    const { hasAnOpPlan, divisionId } =
      await this.departmentService.getHasAnOpPlanColumnValue(
        assignment.entityId,
      );

    if (hasAnOpPlan) {
      const draftDepartmentOP =
        await this.operationPlanRepository.getOPbyEntityEndStatuses(
          [assignment.entityId],
          EOperationPlanEntityType.DEPARTMENT,
          opPlanStatuses,
        );

      if (draftDepartmentOP.length) {
        departmentIds.push(assignment.entityId);
      }
    } else {
      const draftDivisionOP =
        await this.operationPlanRepository.getOPbyEntityEndStatuses(
          [divisionId],
          EOperationPlanEntityType.DIVISION,
          opPlanStatuses,
        );
      if (draftDivisionOP.length) {
        divisionIds.push(divisionId);
      }
    }
  }

  async processDivisionAssignment(
    assignment: RoleAssignment,
    departmentIds: number[],
    divisionIds: number[],
    role: ERole,
    action: EPermissionAction,
  ) {
    const { departments, hasAnOpPlan } =
      await this.divisionService.getHasAnOpPlanColumnValue(assignment.entityId);

    if (
      action === EPermissionAction.CREATE &&
      role === ERole.STANDARD_USER &&
      !hasAnOpPlan
    ) {
      divisionIds.push(assignment.entityId);
    }

    if (
      (action === EPermissionAction.VIEW && hasAnOpPlan) ||
      ([EPermissionAction.UPDATE, EPermissionAction.CREATE].includes(action) &&
        [
          ERole.DIVISION_ADMINISTRATOR,
          ERole.MANAGING_DIRECTOR,
          ERole.PLATFORM_ADMINISTRATOR,
        ].includes(role))
    ) {
      if (role === ERole.MANAGING_DIRECTOR) {
        divisionIds.push(assignment.entityId);
      } else {
        const draftDivision =
          await this.operationPlanRepository.getOPbyEntityEndStatuses(
            [assignment.entityId],
            EOperationPlanEntityType.DIVISION,
            [EOperationPlanStatus.DRAFT],
          );

        if (draftDivision.length) {
          divisionIds.push(assignment.entityId);
        }
      }
    }

    if (
      departments &&
      departments.length &&
      (!hasAnOpPlan ||
        [ERole.DIVISION_ADMINISTRATOR, ERole.MANAGING_DIRECTOR].includes(
          role,
        )) &&
      role !== ERole.DEPARTMENT_ADMINISTRATOR
    ) {
      const departmentIdsList = departments.map((department) => department.id);
      const statuses = [];
      if (action !== EPermissionAction.VIEW) {
        if (role === ERole.MANAGING_DIRECTOR) {
          statuses.push(EOperationPlanStatus.DIVISION_REVIEW);
        }
        if (role === ERole.PLATFORM_ADMINISTRATOR) {
          statuses.push(EOperationPlanStatus.PLATFORM_ADMINISTRATOR_REVIEW);
        } else {
          statuses.push(EOperationPlanStatus.DRAFT);
        }
      }

      const draftDepartmentOPs =
        await this.operationPlanRepository.getOPbyEntityEndStatuses(
          departmentIdsList,
          EOperationPlanEntityType.DEPARTMENT,
          statuses,
        );

      if (draftDepartmentOPs && draftDepartmentOPs.length) {
        draftDepartmentOPs.forEach((op) => departmentIds.push(op.entityId));
      }
    }
  }

  async roleGroupOnePermissions(action: EPermissionAction, role: UserRole) {
    const opPlanStatuses = [];

    if (action === EPermissionAction.UPDATE) {
      role.role === ERole.HEAD_OF_DEPARTMENT_OR_MANAGEMENT_UNIT
        ? opPlanStatuses.push(
            EOperationPlanStatus.DRAFT,
            EOperationPlanStatus.DEPARTMENT_REVIEW,
          )
        : opPlanStatuses.push(EOperationPlanStatus.DRAFT);
    }
    return this.roleGroupPermissions(action, role, opPlanStatuses);
  }

  async roleGroupTwoPermissions(action: EPermissionAction, role: UserRole) {
    const opPlanStatuses =
      role.role === ERole.MANAGING_DIRECTOR
        ? [EOperationPlanStatus.DRAFT, EOperationPlanStatus.DIVISION_REVIEW]
        : [EOperationPlanStatus.DRAFT];

    return this.roleGroupPermissions(
      action,
      role,
      opPlanStatuses,
      role.role !== ERole.DEPARTMENT_ADMINISTRATOR,
    );
  }

  async roleGroupThreePermissions(action: EPermissionAction, role: UserRole) {
    const opPlanStatuses = [EOperationPlanStatus.DRAFT];

    if (action === EPermissionAction.VIEW) {
      const departmentIds: number[] = [];
      const divisionIds: number[] = [];

      const entities = await this.operationPlanRepository.getAllOPEntities();

      entities.forEach((entity) => {
        switch (entity.entityType) {
          case EOperationPlanEntityType.DIVISION:
            divisionIds.push(entity.entityId);
            break;
          case EOperationPlanEntityType.DEPARTMENT:
            departmentIds.push(entity.entityId);
            break;
          default:
            break;
        }
      });

      return {
        divisionIds,
        departmentIds,
      };
    }

    return this.roleGroupPermissions(action, role, opPlanStatuses);
  }

  async roleGroupFourPermissions(action: EPermissionAction, role: UserRole) {
    const opPlanStatuses = [EOperationPlanStatus.DRAFT];
    return this.roleGroupPermissions(action, role, opPlanStatuses);
  }

  async getUserOPPermissions(
    user: User,
    action: EPermissionAction,
  ): Promise<IOPEntityIds> {
    const departmentIds: number[] = [];
    const divisionIds: number[] = [];
    for (const role of user.roles) {
      if ([ERole.PLATFORM_ADMINISTRATOR, ERole.EXECUTIVE].includes(role.role)) {
        const result = await this.roleGroupThreePermissions(action, role);
        departmentIds.push(...result.departmentIds);
        divisionIds.push(...result.divisionIds);
        break;
      }

      const groupPermissions = {
        [ERole.HEAD_OF_DEPARTMENT_OR_MANAGEMENT_UNIT]:
          this.roleGroupOnePermissions,
        [ERole.DEPARTMENT_ADMINISTRATOR]: this.roleGroupOnePermissions,
        [ERole.MANAGING_DIRECTOR]: this.roleGroupTwoPermissions,
        [ERole.DIVISION_ADMINISTRATOR]: this.roleGroupTwoPermissions,
        [ERole.STANDARD_USER]: this.roleGroupFourPermissions,
      };

      const getPermissions = groupPermissions[role.role];
      if (getPermissions) {
        const result = await getPermissions.call(this, action, role);

        departmentIds.push(...result.departmentIds);
        divisionIds.push(...result.divisionIds);
      }
    }

    return {
      departmentIds: Array.from(new Set(departmentIds)),
      divisionIds: Array.from(new Set(divisionIds)),
    };
  }

  async getOpPlanEntity(
    entityType: EOperationPlanEntityType,
    entityId: number,
  ): Promise<TDepartmentResponse | TDivisionResponse> {
    switch (entityType) {
      case EOperationPlanEntityType.DEPARTMENT:
        return this.departmentService.findById(entityId, true);
      case EOperationPlanEntityType.DIVISION:
        return this.divisionService.findById(entityId, true);
      default:
        throw new BadRequestException(
          OPERATION_PLAN_ERROR_VOCABULARY.WRONG_OPERATION_PLAN_ENTITY_TYPE,
        );
    }
  }

  async changeHasOpFlag(
    entityType: EOperationPlanEntityType,
    entityId: number,
    hasOpPlan = true,
  ) {
    switch (entityType) {
      case EOperationPlanEntityType.DEPARTMENT:
        return this.departmentService.changeHasAnOpPlanValue(
          entityId,
          hasOpPlan,
        );
      case EOperationPlanEntityType.DIVISION:
        return this.divisionService.changeHasAnOpPlanValue(entityId, hasOpPlan);
      default:
        throw new BadRequestException(
          OPERATION_PLAN_ERROR_VOCABULARY.WRONG_OPERATION_PLAN_ENTITY_TYPE,
        );
    }
  }

  getOpPlanPreFilledFields(
    opPlanEntity: TDepartmentResponse | TDivisionResponse,
    opPlanYear: number,
    entityType: EOperationPlanEntityType,
  ) {
    let title: string;
    let sectionOneTitle: string;
    let sectionTwoTitle: string;
    let sectionThreeTitle: string;
    const sectionThreeTable: Table = {
      columns: [
        {
          header: 'Key Processes',
          accessorKey: 'keyProcesses',
          size: 319.5,
        },
        { header: 'Outcomes', accessorKey: 'outcomes', size: 319.5 },
        { header: 'Deliverables', accessorKey: 'deliverables', size: 319.5 },
        {
          header: 'Primary Customers',
          accessorKey: 'primaryCustomers',
          size: 319.5,
        },
      ],
      data: [],
    };

    let sectionFourTitle: string;
    let sectionFiveTitle: string;
    const sectionFiveTable: Table = {
      columns: [
        {
          header: `${opPlanEntity.shortName}`,
          accessorKey: 'shortName',
          size: 400,
        },
        {
          header: `Current Staff ${new Date().getFullYear()}`,
          accessorKey: 'currentStaff',
          size: 219.5,
        },
        {
          header: `Total ${new Date().getFullYear()}`,
          accessorKey: 'total',
          size: 219.5,
        },
        {
          header: `Required Additional ${opPlanYear}`,
          accessorKey: 'requiredAdditional',
          size: 219.5,
        },
        {
          header: `Total ${opPlanYear}`,
          accessorKey: 'totalNext',
          size: 219.5,
        },
        {
          header: `Total Number of ${opPlanEntity.shortName} STAFF`,
          accessorKey: 'totalNumberOfSTAFF',
          size: 400,
        },
      ],
      data: [],
    };

    const sectionSixTable: Table = {
      columns: [
        {
          header: 'Risks',
          accessorKey: 'risks',
          size: 639,
        },
        {
          header: 'Mitigants',
          accessorKey: 'mitigants',
          size: 639,
        },
      ],
      data: [],
    };

    const includedChildrenStyles = createIncludedChildrenStyles();

    switch (entityType) {
      case EOperationPlanEntityType.DEPARTMENT:
        const { shortName, fullName, type } =
          opPlanEntity as TDepartmentResponse;

        title =
          type === EDepartmentType.MANAGEMENT_UNIT
            ? `${fullName} Unit (${shortName}) ${opPlanYear} Operational Plan`
            : `${fullName} Department (${shortName}) ${opPlanYear} Operational Plan`;

        sectionOneTitle =
          type === EDepartmentType.MANAGEMENT_UNIT
            ? `Overview of the ${shortName} Unit`
            : `Overview of the ${shortName} Department`;

        sectionTwoTitle =
          type === EDepartmentType.MANAGEMENT_UNIT
            ? 'Management Unit Goal'
            : 'Departmental Goal';
        sectionThreeTitle = `${shortName} Collaboration and Synergies across the Bank`;
        sectionFourTitle = `${shortName}'s Operational Plan for ${opPlanYear}`;
        sectionFiveTitle = `Resources needed to support ${shortName}'s ${opPlanYear} Operational Plan`;
        break;
      case EOperationPlanEntityType.DIVISION:
        const { shortName: divisionShortName, fullName: divisionFullName } =
          opPlanEntity as TDivisionResponse;
        title = `${divisionFullName} Division (${divisionShortName}) ${opPlanYear} Operational Plan`;

        sectionOneTitle = `Overview of the ${divisionShortName} Division`;
        sectionTwoTitle = 'Division Goal';
        sectionThreeTitle = `${divisionShortName} Collaboration and Synergies across the Bank`;
        sectionFourTitle = `${divisionShortName}'s Operational Plan for ${opPlanYear}`;
        sectionFiveTitle = `Resources needed to support ${divisionShortName}'s ${opPlanYear} Operational Plan`;
        break;
      default:
        break;
    }

    return {
      title,
      sections: {
        section1: {
          title: sectionOneTitle,
          content: [
            {
              type: ESectionContentType.SUBSECTION,
              value: createSubsectionObject({
                ...includedChildrenStyles,
                text: `${opPlanEntity.shortName} Mission`,
              }),
            },
            {
              type: ESectionContentType.DESCRIPTION,
              value: createDescriptionObject(),
            },
            {
              type: ESectionContentType.SUBSECTION,
              value: createSubsectionObject({
                ...includedChildrenStyles,
                text: `${opPlanEntity.shortName} Structure and Governance`,
              }),
            },
            {
              type: ESectionContentType.DESCRIPTION,
              value: createDescriptionObject(),
            },
          ],
          entities: null,
        },
        section2: {
          title: sectionTwoTitle,
          entities: null,
        },
        section3: {
          title: sectionThreeTitle,
          table: sectionThreeTable,
          entities: null,
        },
        section4: {
          title: sectionFourTitle,
          entities: [],
        },
        section5: {
          title: sectionFiveTitle,
          table: sectionFiveTable,
          entities: [],
          content: [
            {
              type: ESectionContentType.SUBSECTION,
              value: createSubsectionObject({
                ...includedChildrenStyles,
                text: 'Required Manpower',
              }),
            },
            {
              type: ESectionContentType.DESCRIPTION,
              value: createDescriptionObject(),
            },
          ],
        },
        section6: {
          title: 'Budget',
          content: [],
          budget: '',
        },
        section7: {
          title: 'Risks and mitigants',
          table: sectionSixTable,
          entities: null,
        },
      },
    };
  }

  async checkOPermissions(
    user: User,
    entityId: number,
    entityType: EOperationPlanEntityType,
    action: EPermissionAction,
  ) {
    const opPlanEntityIds = await this.getUserOPPermissions(user, action);

    switch (entityType) {
      case EOperationPlanEntityType.DIVISION:
        if (!opPlanEntityIds.divisionIds.includes(entityId)) {
          throw new ForbiddenException(
            OPERATION_PLAN_ERROR_VOCABULARY.OPERATION_PLAN_ACCESS_DENIED,
          );
        }
        break;
      case EOperationPlanEntityType.DEPARTMENT:
        if (!opPlanEntityIds.departmentIds.includes(entityId)) {
          throw new ForbiddenException(
            OPERATION_PLAN_ERROR_VOCABULARY.OPERATION_PLAN_ACCESS_DENIED,
          );
        }
        break;
      default:
        break;
    }
  }

  async create(data: CreateOperationPlanDto, user: User) {
    const { entityType, entityId } = data;
    const opPlanEntity = await this.getOpPlanEntity(entityType, entityId);

    if (opPlanEntity.hasAnOpPlan) {
      throw new BadRequestException(
        OPERATION_PLAN_ERROR_VOCABULARY.OPERATION_PLAN_ALREADY_EXISTS,
      );
    }

    if (!opPlanEntity.canHasAnOpPlan) {
      throw new BadRequestException(
        OPERATION_PLAN_ERROR_VOCABULARY.OPERATION_PLAN_CAN_NOT_BE_CREATED,
      );
    }

    await this.checkOPermissions(
      user,
      entityId,
      entityType,
      EPermissionAction.CREATE,
    );

    const currentYear = new Date().getFullYear();
    const nextYear = currentYear + 1;

    const opPlanPreFieldData = this.getOpPlanPreFilledFields(
      opPlanEntity,
      nextYear,
      entityType,
    );

    const result = await this.operationPlanRepository.create({
      entityType,
      entityId,
      year: nextYear,
      status: EOperationPlanStatus.DRAFT,
      createdByUser: user.id,
      ...opPlanPreFieldData,
    });

    const lexicalDocument = this.transformOpToLexicalJSON(result);
    await this.operationPlanRepository.update(result._id, {
      lexicalDocument,
    } as unknown as OperationPlan);

    await this.changeHasOpFlag(entityType, entityId, true);

    return {
      ...result,
      lexicalDocument,
      id: result._id,
    };
  }

  async findOne(id: string, user: User) {
    const operationPlan = await this.operationPlanRepository.findOne(id);
    if (!operationPlan) {
      throw new NotFoundException(
        OPERATION_PLAN_ERROR_VOCABULARY.OPERATION_PLAN_NOT_FOUND,
      );
    }

    const opPlanEntityIds = await this.getUserOPPermissions(
      user,
      EPermissionAction.VIEW,
    );
    switch (operationPlan.entityType) {
      case EOperationPlanEntityType.DIVISION:
        if (!opPlanEntityIds.divisionIds.includes(operationPlan.entityId)) {
          return {};
        }
        break;
      case EOperationPlanEntityType.DEPARTMENT:
        if (!opPlanEntityIds.departmentIds.includes(operationPlan.entityId)) {
          return {};
        }
        break;
      default:
        break;
    }

    const operationPlanEntity = await this.getOpPlanEntity(
      operationPlan.entityType,
      operationPlan.entityId,
    );

    const createdByUser = await this.userService.getUserNameById(
      operationPlan.createdByUser,
    );

    const operationalPlanReview =
      await this.operationalPlanReviewService.getByOpPlanId(
        operationPlan._id.toString(),
      );

    const changedByUser = operationPlan.changedByUser
      ? await this.userService.getUserNameById(operationPlan.changedByUser)
      : null;

    return {
      ...operationPlan,
      changedByUser,
      createdByUser,
      approvedByUser: operationalPlanReview
        ? operationalPlanReview.requester
        : null,
      [String(operationPlan.entityType).toLowerCase()]: operationPlanEntity,
    };
  }

  async findAll(operationalPlanListDto: GetOperationPlanListDto, user: User) {
    const { limit, page, opPlanFilter } = operationalPlanListDto;

    const opPlanEntityIds = await this.getUserOPPermissions(
      user,
      EPermissionAction.VIEW,
    );

    if (
      !opPlanEntityIds.divisionIds.length &&
      !opPlanEntityIds.departmentIds.length
    ) {
      return {
        count: 0,
        rows: [],
      };
    }

    const operationPlan =
      await this.operationPlanRepository.findAndCountAllOpPlans(
        opPlanFilter,
        opPlanEntityIds,
        {
          page,
          limit,
          sort: { createdAt: -1 },
        },
      );

    if (!operationPlan.count) {
      return operationPlan;
    }

    const opPlanWithRelations = [];

    for (const opPlan of operationPlan.rows) {
      const operationPlanEntity = await this.getOpPlanEntity(
        opPlan.entityType,
        opPlan.entityId,
      );

      const createdByUser = await this.userService.getUserNameById(
        opPlan.createdByUser,
      );

      const operationalPlanReview =
        await this.operationalPlanReviewService.getByOpPlanId(
          opPlan._id.toString(),
        );

      const changedByUser = opPlan.changedByUser
        ? await this.userService.getUserNameById(opPlan.changedByUser)
        : null;

      opPlanWithRelations.push({
        ...opPlan,
        id: opPlan._id,
        changedByUser,
        createdByUser,
        approvedByUser: operationalPlanReview
          ? operationalPlanReview.requester
          : null,
        [String(opPlan.entityType).toLowerCase()]: operationPlanEntity,
      });
    }

    return {
      rows: opPlanWithRelations,
      count: operationPlan.count,
    };
  }

  async removeUnusedOpPlanImages(
    newImageUrls: string[],
    opPlanId: string,
  ): Promise<void> {
    const oldImageLinks =
      await this.operationPlanImageRepository.findAllImagesToRemove(
        opPlanId,
        newImageUrls,
      );

    for (const oldLink of oldImageLinks) {
      if (!newImageUrls.includes(oldLink.url)) {
        await this.operationPlanImageRepository.delete(String(oldLink._id));
        await this.fileService.deleteImageFromS3(oldLink.url);
      }
    }
  }

  async updateOpPlan(id: string, data: ManipulateOperationPlanDto, user: User) {
    const { entityType, entityId } = data;
    await this.getOpPlanEntity(entityType, entityId);
    await this.findOne(id, user);

    await this.checkOPermissions(
      user,
      entityId,
      entityType,
      EPermissionAction.UPDATE,
    );

    const { updatedOpPlan, newImageUrls } =
      await this.fileService.processObjectAndUploadImages(
        data as unknown as Partial<OperationPlan>,
      );
    await this.removeUnusedOpPlanImages(newImageUrls, id);

    const operationPlanFields = {
      ...updatedOpPlan,
      changedByUser: user.id,
    } as unknown as OperationPlan;

    await this.operationPlanImageRepository.insertMany(
      newImageUrls.map((url) => {
        return {
          url,
          operationPlanId: id,
        } as OperationPlanImage;
      }),
    );
    const result = await this.operationPlanRepository.update(
      id,
      operationPlanFields,
    );
    const lexicalDocument = this.transformOpToLexicalJSON(result);
    return this.operationPlanRepository.update(id, {
      lexicalDocument,
    } as unknown as OperationPlan);
  }

  async getOpPermissions(sessionUser: User) {
    const opPlanPermissions: {
      [key in EOperationPlanEntityType]: {
        [key in EPermissionAction]?: number[];
      };
    } = {
      [EOperationPlanEntityType.DEPARTMENT]: {
        [EPermissionAction.CREATE]: [],
      },
      [EOperationPlanEntityType.DIVISION]: {
        [EPermissionAction.CREATE]: [],
      },
    };

    if (!sessionUser.roles?.length) {
      return opPlanPermissions;
    }

    const opPlanEntityIds = await this.getUserOPPermissions(
      sessionUser,
      EPermissionAction.CREATE,
    );

    if (
      !opPlanEntityIds.divisionIds.length &&
      !opPlanEntityIds.departmentIds.length
    ) {
      return opPlanPermissions;
    }

    opPlanPermissions.Department[EPermissionAction.CREATE].push(
      ...opPlanEntityIds.departmentIds,
    );

    opPlanPermissions.Division[EPermissionAction.CREATE].push(
      ...opPlanEntityIds.divisionIds,
    );

    return opPlanPermissions;
  }

  async updateOnEditFlag(
    id: string,
    onEdit: boolean,
    userId: number,
  ): Promise<void> {
    await this.operationPlanRepository.updateOnEditFlag(id, onEdit, userId);
  }

  // Temporary logic, will be removed after the implementation of multi-collaboration mode
  @Cron('*/10 * * * *')
  async handleNotActiveEditCron() {
    const tenMinutesAgo = new Date(Date.now() - 10 * 60 * 1000);
    await this.operationPlanRepository.updateOnEditFlagWhereEditNotActive(
      tenMinutesAgo,
    );
  }

  async generatePDF(htmlString: string, filename: string) {
    try {
      const browser = await puppeteer.launch();
      const page = await browser.newPage();

      await page.setContent(htmlString);

      const pdfBuffer = await page.pdf({
        format: 'A4',
        printBackground: true,
        displayHeaderFooter: true,
        headerTemplate: '<span></span>',
        footerTemplate: `
        <div style="font-size: 10px; width: 100%; text-align: center; margin-top: 10px;">
          Page <span class="pageNumber"></span> of <span class="totalPages"></span>
        </div>
      `,
        margin: {
          top: '40px',
          bottom: '40px',
        },
      });

      await browser.close();

      const pdfBase64 = Buffer.from(pdfBuffer).toString('base64');
      return this.fileService.uploadBase64PDFToS3(pdfBase64, filename);
    } catch (error) {
      throw new HttpException(
        OPERATION_PLAN_ERROR_VOCABULARY.ERROR_WHILE_GENERATING_PDF,
        500,
      );
    }
  }

  private parseTable(table: Table) {
    const lexicalTable = {
      children: [],
      direction: null,
      format: '',
      indent: 0,
      type: 'table',
      version: 1,
    };
    const tableCellExample = {
      children: [],
      direction: null,
      format: '',
      indent: 0,
      type: 'tablecell',
      version: 1,
      backgroundColor: null,
      colSpan: 1,
      headerState: 3,
      rowSpan: 1,
    };
    const tableRowExample = {
      children: [],
      direction: null,
      format: '',
      indent: 0,
      type: 'tablerow',
      version: 1,
    };

    const tableHeader = cloneDeep(tableRowExample);
    table.columns.forEach((column) => {
      const cell = cloneDeep(tableCellExample);
      cell.children.push({
        children: [
          {
            detail: 0,
            format: 0,
            mode: 'normal',
            style: '',
            text: column.header,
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
      });
      tableHeader.children.push(cell);
    });
    lexicalTable.children.push(tableHeader);

    table.data.forEach((row) => {
      const tableRaw = cloneDeep(tableRowExample);
      Object.keys(row).forEach((key) => {
        const cell = cloneDeep(tableCellExample);
        cell.children.push({
          children: [
            {
              detail: 0,
              format: 0,
              mode: 'normal',
              style: '',
              text: row[key],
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
        });
        tableRaw.children.push(cell);
      });
      lexicalTable.children.push(tableRaw);
    });

    return lexicalTable;
  }

  private transformOpToLexicalJSON(document: OperationPlan) {
    const lexicalDocument = {
      editorState: {
        root: {
          children: [],
          direction: null,
          format: '',
          indent: 0,
          type: 'root',
          version: 1,
        },
      },
      version: 1,
    };
    const sectionsNames = Object.keys(document.sections);

    sectionsNames.forEach((sectionName) => {
      const section = document.sections[sectionName];

      if (section['title']) {
        lexicalDocument.editorState.root.children.push({
          children: [
            {
              detail: 0,
              format: 0,
              mode: 'normal',
              style: '',
              text: section['title'],
              type: 'text',
              version: 1,
            },
          ],
          direction: 'ltr',
          format: '',
          indent: 0,
          type: 'heading',
          version: 1,
          tag: 'h1',
        });
      }

      if (section.content) {
        const subSectionsNames = Object.keys(section.content);
        subSectionsNames
          .map((subSectionName) => {
            return JSON.parse(section.content[subSectionName]).root.children;
          })
          .flat()
          .forEach((el) => lexicalDocument.editorState.root.children.push(el));
      }

      if (section.table) {
        lexicalDocument.editorState.root.children.push(
          this.parseTable(section.table),
        );
      }

      lexicalDocument.editorState.root.children.push({
        children: [],
        direction: 'ltr',
        format: '',
        indent: 0,
        type: 'paragraph',
        version: 1,
        textFormat: 0,
        textStyle: '',
      });
    });

    return JSON.stringify(lexicalDocument);
  }
}
