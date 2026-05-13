import type { RoleAssignment } from '@common/database/models/role-assignment.model';
import type { User } from '@common/database/models/user.model';
import { IAuditLogMetadata } from '@modules/audit-log/interfaces/seq.interface';
import { EUserAssignment } from '@modules/user/enums/user-assignment.enum';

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

export function formatUserFullName(user: {
  firstName?: string;
  lastName?: string;
}): string {
  return `${user.firstName ?? ''} ${user.lastName ?? ''}`.trim();
}

/**
 * PDF "Created User" / "Deactivated User" snapshot fields (plus job title keys for API consumers).
 */
export function buildUserAuditSnapshotPayload(input: {
  employeeId: string;
  firstName: string;
  lastName: string;
  email: string;
  jobTitleId: number;
  jobTitleShortName?: string | null;
  jobTitleFullName?: string | null;
  roles: string[];
  assignment?: string;
  assignmentId?: number;
}): Record<string, unknown> {
  const fullName = formatUserFullName(input);
  const uniqueRoles = [...new Set(input.roles)];
  const out: Record<string, unknown> = {
    employeeId: input.employeeId,
    firstName: input.firstName,
    lastName: input.lastName,
    fullName,
    email: input.email,
    jobTitleId: input.jobTitleId,
    roles: uniqueRoles,
    roleDisplay: uniqueRoles.join(', '),
  };
  if (input.jobTitleShortName != null && input.jobTitleShortName !== '') {
    out.designation = input.jobTitleShortName;
    out.jobTitleShortName = input.jobTitleShortName;
  }
  if (input.jobTitleFullName != null && input.jobTitleFullName !== '') {
    out.jobTitleFullName = input.jobTitleFullName;
  }
  if (input.assignment !== undefined && input.assignmentId !== undefined) {
    out.assignment = input.assignment;
    out.assignmentId = input.assignmentId;
  }
  return out;
}
