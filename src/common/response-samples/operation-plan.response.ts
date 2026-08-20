import { IBaseResponseSample } from '@common/interfaces/response-samples.interface';
import { HttpStatus } from '@nestjs/common';
import { divisionWithoutJoins } from '@common/response-samples/division.response';
import { OPERATION_PLAN_ERROR_VOCABULARY } from '@common/error-vocabularies/operation-plan.error.vocabulary';
import { IOperationPlanBaseResponse } from '@common/interfaces/operation-plan.interface';
import { EOperationPlanEntityType } from '@common/enums/operation-plan.enum';
import { EOperationPlanStatus } from '@modules/operation-plan/enums/operation-plan-status.enum';
import { EPermissionAction } from '@common/enums/permission-action.enum';
import { EUserAssignmentForCSVUpload } from '@modules/user/enums/user-assignment.enum';

export const OPPlanUser = {
  id: 3,
  firstName: 'test',
  lastName: 'test',
};

export const operationPlanBase: IOperationPlanBaseResponse = {
  id: '66a1e8c74d373f766447957c',
  entityType: EOperationPlanEntityType.DIVISION,
  opPlanHTML: 'test',
  entityId: 1,
  year: new Date().getFullYear() + 1,
  subsection: 'test',
  status: EOperationPlanStatus.APPROVED,
  changedByUser: OPPlanUser,
  createdByUser: OPPlanUser,
  approvedByUser: OPPlanUser,
  division: divisionWithoutJoins,
  createdAt: new Date(),
  updatedAt: new Date(),
  duplicatedActivitiesCount: 4,
  belongsToArchivedEntity: false,
};

export const createOperationPlanResponse: IBaseResponseSample = {
  status: 201,
  description: 'Create operation plan',
  schema: {
    example: {
      entityType: EOperationPlanEntityType.DIVISION,
      entityId: 1,
      year: new Date().getFullYear() + 1,
      title: 'test',
      status: EOperationPlanStatus.DRAFT,
      sections: {},
      createdByUser: 1,
      id: '66a1e8c74d373f766447957c',
      createdAt: new Date(),
      updatedAt: new Date(),
      division: divisionWithoutJoins,
    },
  },
};

export const getDiffBetweenTwoOPVersions = {
  status: 200,
  description: 'Get diff between two operation plan versions',
  schema: {
    example: [
      {
        path: 'sections.section1.title',
        valueInMain: 'test 1',
        valueInCopy: 'test 2',
      },
    ],
  },
};

export const getCheckIfUpdatedInfo = {
  status: 200,
  description: 'Check info if main OP was updated',
  schema: {
    example: {
      id: 1,
      email: 'test@gmail.com',
      firstName: 'test',
      lastName: 'test',
    },
  },
};

export const getEditingUsers = {
  status: 200,
  description: 'Get operation plan editing users',
  schema: {
    example: [
      {
        id: 1,
        email: 'test@gmail.com',
        firstName: 'test',
        lastName: 'test',
      },
    ],
  },
};

export const getOperationPlanResponse: IBaseResponseSample & {
  schema: {
    example: IOperationPlanBaseResponse;
  };
} = {
  status: 200,
  description: 'Get operation plan',
  schema: {
    example: operationPlanBase,
  },
};

export const operationPLanNotFoundResponse = {
  status: HttpStatus.NOT_FOUND,
  description: OPERATION_PLAN_ERROR_VOCABULARY.OPERATION_PLAN_NOT_FOUND.message,
  schema: {
    example: {
      statusCode: HttpStatus.NOT_FOUND,
      message: OPERATION_PLAN_ERROR_VOCABULARY.OPERATION_PLAN_NOT_FOUND.message,
      error: 'NotFound',
    },
  },
};

export const updateOperationPlanResponse: IBaseResponseSample = {
  status: 200,
  description: 'Update operation plan',
  schema: {
    example: operationPlanBase,
  },
};

export const cancelOpEditResponse: IBaseResponseSample = {
  status: 200,
  description: 'Cancel operation plan edit',
};

export const closeOpEditResponse: IBaseResponseSample = {
  status: 200,
  description: 'Cancel operation plan edit. Save and close copy.',
};

export const getOpPlanListResponse: IBaseResponseSample & {
  schema: {
    example: {
      count: number;
      rows: IOperationPlanBaseResponse[];
    };
  };
} = {
  status: 200,
  description: 'Get operation plan list',
  schema: {
    example: {
      count: 1,
      rows: [
        {
          ...operationPlanBase,
          copies: [
            {
              _id: '66a1e8c74d373f766447957c',
            },
          ],
        },
      ],
    },
  },
};

export const getOpPlanSettingResponse = {
  status: 200,
  description: 'Get operation plan permissions',
  schema: {
    example: {
      [EUserAssignmentForCSVUpload.DEPARTMENT]: {
        [EPermissionAction.CREATE_OP_PLAN]: [],
        [EPermissionAction.UPDATE_OP_PLAN]: [],
        [EPermissionAction.VIEW_OP_PLAN]: [9],
      },
      [EUserAssignmentForCSVUpload.DIVISION]: {
        [EPermissionAction.CREATE_OP_PLAN]: [],
        [EPermissionAction.UPDATE_OP_PLAN]: [],
        [EPermissionAction.VIEW_OP_PLAN]: [8, 7],
      },
    },
  },
};

export const getOperationPlanPermisionsByIdsResponse = {
  status: 200,
  description: 'Get operation plan permissions by ids',
  schema: {
    example: {
      '66a1e8c74d373f766447957c': {
        [EPermissionAction.UPDATE_OP_PLAN]: [],
        [EPermissionAction.VIEW_OP_PLAN]: [9],
        [EPermissionAction.REQUEST_DOCUMENT_REVIEW]: [],
        [EPermissionAction.REQUEST_EXECUTIVE_REVIEW]: [],
      },
    },
  },
};

export const getYearsFilterResponse: IBaseResponseSample = {
  status: 201,
  description: 'Get years for dashboard filter',
  schema: {
    example: [2024, 2025, 2026],
  },
};

export const getOpAttachmentsResponse: IBaseResponseSample = {
  status: 200,
  description: 'Get operation plan attachments',
  schema: {
    example: [
      {
        id: 1,
        filename: 'attachment-file.svg',
        documentId: '507f1f77bcf86cd799439011',
        createdAt: new Date(),
        updatedAt: new Date(),
      },
    ],
  },
};

export const getAllowedYearsResponse: IBaseResponseSample = {
  status: 200,
  description: 'Get allowed OP years',
  schema: {
    example: [2023, 2024, 2025, 2026],
  },
};
