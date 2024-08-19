import { EOperationPlanStatus } from '@modules/operation-plan/enums/operation-plan-status.enum';
import {
  BadRequestException,
  forwardRef,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { OperationPlanRepository } from '@modules/operation-plan/repositories/operation-plan.repository';
import { ManipulateOperationPlanDto } from '@modules/operation-plan/dto/manipulate-operation-plan.dto';
import { DepartmentService } from '@modules/department/department.service';
import { DivisionService } from '@modules/division/division.service';
import { EOperationPlanEntityType } from '@common/enums/operation-plan.enum';
import { OPERATION_PLAN_ERROR_VOCABULARY } from '@common/error-vocabularies/operation-plan.error.vocabulary';
import { OperationPlan } from '@common/database/schemas/operation-plan.schema';
import { TDepartmentResponse } from '@common/types/department.types';
import { TDivisionResponse } from '@common/types/division.types';
import { User } from '@common/database/models/user.model';
import { ERole } from '@modules/user-role/enums/role.enum';
import { EUserAssignment } from '@modules/user/enums/user-assignment.enum';
import { EPermissionAction } from '@common/enums/permission-action.enum';
import { removeDuplicatesFromObjectArrays } from '@common/helpers/object.helper';
import { CreateOperationPlanDto } from '@modules/operation-plan/dto/create-operation-plan.dto';
import { OperationalPlanReviewService } from '@modules/operational-plan-review/operational-plan-review.service';
import { UserService } from '@modules/user/user.service';
import { GetOperationPlanListDto } from '@modules/operation-plan/dto/get-operation-plan-list.dto';
import { FileService } from '@modules/file/file.service';
import { OperationPlanImageRepository } from '@modules/operation-plan/repositories/operation-plan-image.repository';
import { OperationPlanImage } from '@common/database/schemas/operation-plan-image.schema';
import { Table } from '@common/database/schemas/table.schema';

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

    const includedChildrenStyles = {
      detail: 0,
      format: 0,
      mode: 'normal',
      style: '',
      type: 'text',
      version: 1,
    };

    const subsectionRootStyles = {
      direction: 'ltr',
      format: '',
      indent: 0,
      type: 'root',
      version: 1,
    };

    const subsectionChildrenStyles = {
      direction: 'ltr',
      format: '',
      indent: 0,
      type: 'paragraph',
      version: 1,
    };

    const subsectionObject = {
      root: {
        children: [
          {
            children: [],
            ...subsectionChildrenStyles,
          },
        ],
        ...subsectionRootStyles,
      },
    };

    const subsection2Object = {
      root: {
        children: [
          {
            children: [],
            ...subsectionChildrenStyles,
          },
        ],
        ...subsectionRootStyles,
      },
    };

    switch (entityType) {
      case EOperationPlanEntityType.DEPARTMENT:
        const { shortName, fullName } = opPlanEntity as TDepartmentResponse;
        title = `${fullName} Department (${shortName}) ${opPlanYear} Operational Plan`;

        sectionOneTitle = `Overview of the ${shortName} Department`;
        sectionTwoTitle = 'Departmental Goal';
        sectionThreeTitle = `${shortName} Collaboration and Synergies across the Bank`;
        sectionFourTitle = `${shortName}'s Operational Plan for ${opPlanYear}`;
        sectionFiveTitle = `Resources needed to support ${shortName}'s ${opPlanYear} Operational Plan`;
        subsectionObject.root.children[0].children.push({
          ...includedChildrenStyles,
          text: `${shortName} Mission`,
        });
        subsection2Object.root.children[0].children.push({
          ...includedChildrenStyles,
          text: `${shortName} Structure and Governance`,
        });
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
        subsectionObject.root.children[0].children.push({
          ...includedChildrenStyles,
          text: `${divisionShortName} Mission`,
        });
        subsection2Object.root.children[0].children.push({
          ...includedChildrenStyles,
          text: `${divisionShortName} Structure and Governance`,
        });
        break;
      default:
        break;
    }

    const descriptionObject = {
      root: {
        children: [
          {
            children: [
              {
                detail: 0,
                format: 0,
                mode: 'normal',
                style: '',
                text: '',
                type: 'text',
                version: 1,
              },
            ],
            direction: 'ltr',
            format: '',
            indent: 0,
            type: 'paragraph',
            version: 1,
          },
        ],
        direction: 'ltr',
        format: '',
        indent: 0,
        type: 'root',
        version: 1,
      },
    };

    return {
      title,
      sections: {
        section1: {
          title: sectionOneTitle,
          content: {
            subsection1: subsectionObject,
            description1: descriptionObject,
            subsection2: subsection2Object,
            description2: descriptionObject,
          },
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
        },
        section6: {
          title: 'Risks and mitigants',
          table: sectionSixTable,
          entities: null,
        },
      },
    };
  }

  async create(data: CreateOperationPlanDto, createdByUser: number) {
    const { entityType, entityId } = data;

    const opPlanEntity = await this.getOpPlanEntity(entityType, entityId);
    const operationPlan = await this.operationPlanRepository.findOneByEntityId(
      entityId,
      entityType,
    );

    if (operationPlan) {
      throw new BadRequestException(
        OPERATION_PLAN_ERROR_VOCABULARY.OPERATION_PLAN_ALREADY_EXISTS,
      );
    }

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
      createdByUser,
      ...opPlanPreFieldData,
    });

    return {
      ...result,
      id: result._id,
    };
  }

  async findOne(id: string) {
    const operationPlan = await this.operationPlanRepository.findOne(id);

    if (!operationPlan) {
      throw new NotFoundException(
        OPERATION_PLAN_ERROR_VOCABULARY.OPERATION_PLAN_NOT_FOUND,
      );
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

  async findAll(operationalPlanListDto: GetOperationPlanListDto) {
    const { limit, page, opPlanFilter } = operationalPlanListDto;
    const operationPlan =
      await this.operationPlanRepository.findAndCountAllOpPlans(opPlanFilter, {
        page,
        limit,
        sort: { createdAt: -1 },
      });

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

  async updateOpPlan(
    id: string,
    data: ManipulateOperationPlanDto,
    changedByUser: number,
  ) {
    const { entityType, entityId } = data;
    await this.getOpPlanEntity(entityType, entityId);

    await this.findOne(id);

    const { updatedOpPlan, newImageUrls } =
      await this.fileService.processObjectAndUploadImages(
        data as unknown as Partial<OperationPlan>,
      );
    await this.removeUnusedOpPlanImages(newImageUrls, id);

    const operationPlanFields = {
      ...updatedOpPlan,
      changedByUser,
    } as unknown as OperationPlan;

    await this.operationPlanImageRepository.insertMany(
      newImageUrls.map((url) => {
        return {
          url,
          operationPlanId: id,
        } as OperationPlanImage;
      }),
    );
    return this.operationPlanRepository.update(id, operationPlanFields);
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

    if (!sessionUser.roles.length) {
      return opPlanPermissions;
    }

    sessionUser.roles.forEach((userRole) => {
      const { role, roleAssignments } = userRole;
      switch (role) {
        case ERole.STANDARD_USER:
        case ERole.HEAD_OF_DEPARTMENT_OR_MANAGEMENT_UNIT:
        case ERole.DEPARTMENT_ADMINISTRATOR:
        case ERole.MANAGING_DIRECTOR:
        case ERole.DIVISION_ADMINISTRATOR:
        case ERole.PLATFORM_ADMINISTRATOR:
          if (roleAssignments.length) {
            roleAssignments.forEach((roleAssignment) => {
              const { entityType, entityId } = roleAssignment;
              switch (entityType) {
                case EUserAssignment.DEPARTMENT:
                  opPlanPermissions[EOperationPlanEntityType.DEPARTMENT][
                    EPermissionAction.CREATE
                  ].push(entityId);
                  break;

                case EUserAssignment.DIVISION:
                  opPlanPermissions[EOperationPlanEntityType.DIVISION][
                    EPermissionAction.CREATE
                  ].push(entityId);
                  break;
                default:
                  break;
              }
            });
          }
          break;
        case ERole.EXECUTIVE:
          break;
        default:
          break;
      }
    });

    return removeDuplicatesFromObjectArrays(opPlanPermissions);
  }
}
