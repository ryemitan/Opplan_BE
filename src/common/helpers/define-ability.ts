import { AbilityBuilder, createMongoAbility } from '@casl/ability';
import { EPermissionAction } from '@common/enums/permission-action.enum';
import { User } from '@common/database/models/user.model';
import { ERole } from '@modules/user-role/enums/role.enum';

export const defineAbility = (user: User) => {
  const { can, build } = new AbilityBuilder(createMongoAbility);

  // Documents
  can(EPermissionAction.CREATE, 'Document');
  can(EPermissionAction.READ, 'Document');
  can(EPermissionAction.UPDATE, 'Document');
  if (user) can(EPermissionAction.DELETE, 'Document');

  // User
  if (user.roles.some((el) => el.role === ERole.PLATFORM_ADMINISTRATOR)) {
    can(EPermissionAction.MANIPULATE_USER, 'User');
    can(EPermissionAction.READ_USER, 'User');
  }
  if (
    user.roles.some(
      (el) =>
        el.role === ERole.HEAD_OF_DEPARTMENT_OR_MANAGEMENT_UNIT ||
        el.role === ERole.MANAGING_DIRECTOR,
    )
  ) {
    can(EPermissionAction.READ_USER, 'User');
  }

  // Job Title
  if (user.roles.some((el) => el.role === ERole.PLATFORM_ADMINISTRATOR)) {
    can(EPermissionAction.MANIPULATE_JOB_TILE, 'JobTitle');
  }

  // Cluster
  if (user.roles.some((el) => el.role === ERole.PLATFORM_ADMINISTRATOR)) {
    can(EPermissionAction.MANIPULATE_CLUSTER, 'Cluster');
  }

  // Division
  if (user.roles.some((el) => el.role === ERole.PLATFORM_ADMINISTRATOR)) {
    can(EPermissionAction.MANIPULATE_DIVISION, 'Division');
  }

  if (
    user.roles.some((el) =>
      [
        ERole.PLATFORM_ADMINISTRATOR,
        ERole.MANAGING_DIRECTOR,
        ERole.HEAD_OF_DEPARTMENT_OR_MANAGEMENT_UNIT,
        ERole.DIVISION_ADMINISTRATOR,
        ERole.DEPARTMENT_ADMINISTRATOR,
        ERole.EXECUTIVE,
      ].includes(el.role),
    )
  ) {
    can(EPermissionAction.VIEW_DIVISION, 'Division');
  }

  // Department
  if (user.roles.some((el) => el.role === ERole.PLATFORM_ADMINISTRATOR)) {
    can(EPermissionAction.MANIPULATE_DEPARTMENT, 'Department');
  }

  if (
    user.roles.some((el) =>
      [
        ERole.PLATFORM_ADMINISTRATOR,
        ERole.MANAGING_DIRECTOR,
        ERole.HEAD_OF_DEPARTMENT_OR_MANAGEMENT_UNIT,
        ERole.DIVISION_ADMINISTRATOR,
        ERole.DEPARTMENT_ADMINISTRATOR,
        ERole.EXECUTIVE,
      ].includes(el.role),
    )
  ) {
    can(EPermissionAction.VIEW_DEPARTMENT, 'Department');
  }

  // Unit
  if (user.roles.some((el) => el.role === ERole.PLATFORM_ADMINISTRATOR)) {
    can(EPermissionAction.MANIPULATE_UNIT, 'Unit');
  }

  // Objective
  if (user.roles.some((el) => isAllowedToManipulateObjectives(el.role))) {
    can(EPermissionAction.MANIPULATE_OBJECTIVE, 'Objective');
  }

  // assessment-level
  if (user.roles.some((el) => isAllowedToManipulateObjectives(el.role))) {
    can(EPermissionAction.MANIPULATE_ASSESSMENT_LEVEL, 'assessment-level');
  }

  // Operational plan
  if (
    user.roles.some(
      (el) =>
        el.role === ERole.PLATFORM_ADMINISTRATOR ||
        el.role === ERole.STANDARD_USER ||
        el.role === ERole.HEAD_OF_DEPARTMENT_OR_MANAGEMENT_UNIT ||
        el.role === ERole.DEPARTMENT_ADMINISTRATOR ||
        el.role === ERole.MANAGING_DIRECTOR ||
        el.role === ERole.DIVISION_ADMINISTRATOR ||
        el.role === ERole.EXECUTIVE,
    )
  ) {
    can(EPermissionAction.VIEW_OP_PLAN, 'OP');
    can(EPermissionAction.GENERATE_OP_PLAN_PDF, 'OP');
  }

  if (
    user.roles.some(
      (el) =>
        el.role === ERole.STANDARD_USER ||
        el.role === ERole.HEAD_OF_DEPARTMENT_OR_MANAGEMENT_UNIT ||
        el.role === ERole.DEPARTMENT_ADMINISTRATOR ||
        el.role === ERole.MANAGING_DIRECTOR ||
        el.role === ERole.DIVISION_ADMINISTRATOR ||
        el.role === ERole.PLATFORM_ADMINISTRATOR,
    )
  ) {
    can(EPermissionAction.UPDATE_OP_PLAN, 'OP');
    can(EPermissionAction.GET_MAN_POWER, 'User');
  }

  if (
    user.roles.some(
      (el) =>
        el.role === ERole.STANDARD_USER ||
        el.role === ERole.HEAD_OF_DEPARTMENT_OR_MANAGEMENT_UNIT ||
        el.role === ERole.DEPARTMENT_ADMINISTRATOR ||
        el.role === ERole.MANAGING_DIRECTOR ||
        el.role === ERole.DIVISION_ADMINISTRATOR ||
        el.role === ERole.PLATFORM_ADMINISTRATOR,
    )
  ) {
    can(EPermissionAction.CREATE_OP_PLAN, 'OP');
  }

  // Activity
  if (
    user.roles.some((el) =>
      [
        ERole.HEAD_OF_DEPARTMENT_OR_MANAGEMENT_UNIT,
        ERole.DEPARTMENT_ADMINISTRATOR,
        ERole.MANAGING_DIRECTOR,
        ERole.DIVISION_ADMINISTRATOR,
        ERole.EXECUTIVE,
        ERole.DELEGATED_AUTHORITY,
        ERole.PERSONAL_ASSISTANT,
        ERole.PLATFORM_ADMINISTRATOR,
      ].includes(el.role),
    )
  ) {
    can(EPermissionAction.MANIPULATE_ACTIVITY, 'Activity');
  }

  const measureAccess = [
    ERole.HEAD_OF_DEPARTMENT_OR_MANAGEMENT_UNIT,
    ERole.DEPARTMENT_ADMINISTRATOR,
    ERole.PERSONAL_ASSISTANT,
    ERole.MANAGING_DIRECTOR,
    ERole.DIVISION_ADMINISTRATOR,
    ERole.EXECUTIVE,
    ERole.DELEGATED_AUTHORITY,
    ERole.PLATFORM_ADMINISTRATOR,
  ];

  // Target type
  if (user.roles.some((el) => measureAccess.includes(el.role))) {
    can(EPermissionAction.VIEW_TARGET_TYPE, 'TargetType');
  }

  // Measure
  if (user.roles.some((el) => measureAccess.includes(el.role))) {
    can(EPermissionAction.MANIPULATE_MEASURE, 'Measure');
  }

  // Operational plan review
  if (
    user.roles.some(
      (el) =>
        el.role === ERole.PLATFORM_ADMINISTRATOR ||
        el.role === ERole.MANAGING_DIRECTOR ||
        el.role === ERole.HEAD_OF_DEPARTMENT_OR_MANAGEMENT_UNIT ||
        el.role === ERole.EXECUTIVE,
    )
  ) {
    can(EPermissionAction.CAN_APPROVE_DOCUMENT_REVIEW, 'OperationalPlanReview');
    can(EPermissionAction.CAN_REJECT_DOCUMENT_REVIEW, 'OperationalPlanReview');
  }
  if (
    user.roles.some(
      (el) =>
        el.role === ERole.MANAGING_DIRECTOR ||
        el.role === ERole.HEAD_OF_DEPARTMENT_OR_MANAGEMENT_UNIT ||
        el.role === ERole.DIVISION_ADMINISTRATOR ||
        el.role === ERole.DEPARTMENT_ADMINISTRATOR ||
        el.role === ERole.PERSONAL_ASSISTANT ||
        el.role === ERole.PLATFORM_ADMINISTRATOR,
    )
  ) {
    can(EPermissionAction.REQUEST_EXECUTIVE_REVIEW, 'OperationalPlanReview');
  }
  can(EPermissionAction.REQUEST_DOCUMENT_REVIEW, 'OperationalPlanReview');
  can(EPermissionAction.CAN_VIEW_FEEDBACKS, 'OperationalPlanReview');

  return build();
};

function isAllowedToManipulateObjectives(role: ERole) {
  return (
    role === ERole.MANAGING_DIRECTOR ||
    role === ERole.DIVISION_ADMINISTRATOR ||
    role === ERole.HEAD_OF_DEPARTMENT_OR_MANAGEMENT_UNIT ||
    role === ERole.DEPARTMENT_ADMINISTRATOR ||
    role === ERole.EXECUTIVE ||
    role === ERole.PLATFORM_ADMINISTRATOR
  );
}
