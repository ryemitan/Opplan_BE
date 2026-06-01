import type { RoleAssignment } from '@common/database/models/role-assignment.model';
import type { User } from '@common/database/models/user.model';
import { humanizeEnum } from '@modules/audit-log/helpers/audit-log-search.helper';
import { IAuditLogChange } from '@modules/audit-log/interfaces/seq.interface';
import { IAuditLogMetadata } from '@modules/audit-log/interfaces/seq.interface';
import { ERole } from '@modules/user-role/enums/role.enum';
import { EUserAssignment } from '@modules/user/enums/user-assignment.enum';

/** Roles replaced by user.update() on the main assignment (matches destroyRolesWithMainAssignment + HoD). */
export const MANAGED_USER_ROLE_ENUMS: ReadonlySet<ERole> = new Set([
  ERole.STANDARD_USER,
  ERole.PLATFORM_ADMINISTRATOR,
  ERole.DEPARTMENT_ADMINISTRATOR,
  ERole.DIVISION_ADMINISTRATOR,
  ERole.CRR_ADMINISTRATOR,
  ERole.SUBSIDIARY_ADMINISTRATOR,
  ERole.HEAD_OF_DEPARTMENT_OR_MANAGEMENT_UNIT,
]);

/**
 * Main assignment used for audit metadata (division / department / etc.).
 */
export function getMainRoleAssignment(
  user: Pick<User, 'roles'>,
): RoleAssignment | undefined {
  const roleAssignments =
    user.roles?.flatMap((r) => r.roleAssignments ?? []) ?? [];
  return (
    roleAssignments.find((ra) => ra.isMainAssignment) ?? roleAssignments[0]
  );
}

/**
 * Assignment scope metadata for Seq audit logs (matches prior UserService logic).
 */
export function buildUserAssignmentMetadata(
  user: Pick<User, 'roles'>,
): IAuditLogMetadata {
  const main = getMainRoleAssignment(user);
  if (!main) {
    return {};
  }
  switch (main.entityType) {
    case EUserAssignment.DIVISION:
      return { divisionId: main.entityId };
    case EUserAssignment.DEPARTMENT:
      return { departmentId: main.entityId };
    case EUserAssignment.SUBSIDIARY:
      return { subsidiaryId: main.entityId };
    case EUserAssignment.CLUSTER:
      return { clusterId: main.entityId };
    default:
      return {};
  }
}

/**
 * Distinct role enum values for `actorRoles` / display (order preserved).
 */
export function getDistinctActorRolesFromUser(
  user: Pick<User, 'roles'>,
): string[] {
  if (!user.roles?.length) {
    return [];
  }
  const seen = new Set<string>();
  const out: string[] = [];
  for (const r of user.roles) {
    const role = r.role;
    if (role !== undefined && !seen.has(role)) {
      seen.add(role);
      out.push(role);
    }
  }
  return out;
}

/**
 * Administratively managed roles on the user's main assignment scope only.
 * Excludes org-chart roles (executive, special assistant, etc.) so UPDATE audit
 * diffs align with rolesToAdd from the user update DTO.
 */
export function getManagedRolesForMainAssignment(
  user: Pick<User, 'roles'>,
  mainAssignment: RoleAssignment | undefined,
): string[] {
  if (!mainAssignment || !user.roles?.length) {
    return [];
  }
  const { entityType, entityId } = mainAssignment;
  const seen = new Set<string>();
  const out: string[] = [];
  for (const userRole of user.roles) {
    const role = userRole.role;
    if (
      role === undefined ||
      !MANAGED_USER_ROLE_ENUMS.has(role as ERole) ||
      seen.has(role)
    ) {
      continue;
    }
    const onMainAssignment = userRole.roleAssignments?.some(
      (ra) => ra.entityType === entityType && ra.entityId === entityId,
    );
    if (onMainAssignment) {
      seen.add(role);
      out.push(role);
    }
  }
  return out;
}

export function formatUserFullName(user: {
  firstName?: string;
  lastName?: string;
}): string {
  return `${user.firstName ?? ''} ${user.lastName ?? ''}`.trim();
}

/** Matches users-table designation: `{jobTitleShortName}-{entityShortName}`. */
export function buildUserDesignationDisplay(
  jobTitleShortName: string | null | undefined,
  assignmentEntityShortName: string | null | undefined,
  separator = '-',
): string | undefined {
  const title = jobTitleShortName?.trim();
  if (!title) {
    return undefined;
  }
  const entity = assignmentEntityShortName?.trim();
  return entity ? `${title}${separator}${entity}` : title;
}

function assignmentEntityShortNameFromMain(
  main: RoleAssignment | undefined,
): string | undefined {
  if (!main) {
    return undefined;
  }
  switch (main.entityType) {
    case EUserAssignment.CLUSTER:
      return main.cluster?.shortName;
    case EUserAssignment.DIVISION:
      return main.division?.shortName;
    case EUserAssignment.DEPARTMENT:
      return main.department?.shortName;
    case EUserAssignment.SUBSIDIARY:
      return main.subsidiary?.shortName;
    default:
      return undefined;
  }
}

/** Designation from loaded role graph (same shape as users list). */
export function getUserDesignationFromRoleGraph(
  user: Pick<User, 'roles' | 'jobTitle'>,
  separator = '-',
): string | undefined {
  const main = getMainRoleAssignment(user);
  return buildUserDesignationDisplay(
    user.jobTitle?.shortName,
    assignmentEntityShortNameFromMain(main),
    separator,
  );
}

/**
 * User audit snapshot stored in Seq. Keeps fields needed for PDF projection;
 * legacy events with extra keys are still filtered at read time.
 */
export function buildUserAuditSnapshotPayload(input: {
  employeeId: string;
  firstName: string;
  lastName: string;
  email: string;
  jobTitleId: number;
  jobTitleShortName?: string | null;
  jobTitleFullName?: string | null;
  assignmentEntityShortName?: string | null;
  roles: string[];
  assignment?: string;
  assignmentId?: number;
}): Record<string, unknown> {
  const fullName = formatUserFullName(input);
  const uniqueRoles = [...new Set(input.roles)];
  const out: Record<string, unknown> = {
    employeeId: input.employeeId,
    fullName,
    email: input.email,
    roles: uniqueRoles,
    roleDisplay: uniqueRoles.join(', '),
  };
  const designation = buildUserDesignationDisplay(
    input.jobTitleShortName,
    input.assignmentEntityShortName,
  );
  if (designation) {
    out.designation = designation;
  }
  return out;
}

/** Display label for assignment scope, e.g. "Department: FIN". */
export function formatUserAssignmentDisplay(
  assignment: string | undefined,
  entityShortName: string | undefined,
): string {
  if (!assignment) {
    return '';
  }
  const typeLabel = humanizeEnum(assignment);
  const short = entityShortName?.trim();
  return short ? `${typeLabel}: ${short}` : typeLabel;
}

function roleSetKey(roles: string[]): string {
  return [...new Set(roles)].sort().join('|');
}

export function hasRoleSetChanged(
  beforeRoles: string[],
  afterRoles: string[],
): boolean {
  return roleSetKey(beforeRoles) !== roleSetKey(afterRoles);
}

export function diffUserRolesDisplay(
  beforeRoles: string[],
  afterRoles: string[],
): IAuditLogChange | undefined {
  if (!hasRoleSetChanged(beforeRoles, afterRoles)) {
    return undefined;
  }
  const before = [...new Set(beforeRoles)]
    .map((r) => humanizeEnum(r))
    .sort((a, b) => a.localeCompare(b))
    .join(', ');
  const after = [...new Set(afterRoles)]
    .map((r) => humanizeEnum(r))
    .sort((a, b) => a.localeCompare(b))
    .join(', ');
  return {
    field: 'Roles',
    oldValue: before || null,
    newValue: after || null,
  };
}
