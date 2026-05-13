import { User } from '@common/database/models/user.model';
import { ERole } from '@modules/user-role/enums/role.enum';
import { EUserAssignment } from '@modules/user/enums/user-assignment.enum';
import { formatUserFullName } from '@modules/audit-log/helpers/user-audit-context.helper';

/** Join display names for user ids using a preloaded id → name map. */
export function joinNamesForUserIds(
  ids: number[],
  idToName: Map<number, string>,
): string {
  return ids
    .map((id) => idToName.get(id) ?? `#${id}`)
    .filter(Boolean)
    .join(', ');
}

export async function buildIdToFullNameMap(
  userService: { findAllByIds: (ids: number[]) => Promise<User[]> },
  ids: number[],
): Promise<Map<number, string>> {
  const uniq = [...new Set(ids.filter((x) => typeof x === 'number'))];
  if (!uniq.length) {
    return new Map();
  }
  const users = await userService.findAllByIds(uniq);
  return new Map(users.map((u) => [u.id, formatUserFullName(u)]));
}

/**
 * Group users' names by role for a single cluster/division/department entity.
 */
export function collectNamesByAssignmentRole(
  users: User[],
  entityId: number,
  entityType: EUserAssignment,
  roles: ERole[],
): Record<ERole, string[]> {
  const out = {} as Record<ERole, string[]>;
  for (const r of roles) {
    out[r] = [];
  }
  for (const u of users) {
    const name = formatUserFullName(u);
    for (const ur of u.roles || []) {
      if (!roles.includes(ur.role)) {
        continue;
      }
      for (const ra of ur.roleAssignments || []) {
        if (ra.entityId === entityId && ra.entityType === entityType) {
          out[ur.role].push(name);
        }
      }
    }
  }
  return out;
}

export function clusterPersonnelFromRoleBuckets(
  buckets: Record<ERole, string[]>,
): Record<string, unknown> {
  return {
    executiveFullName: (buckets[ERole.EXECUTIVE] ?? [])[0] ?? '',
    personalAssistantFullNames: (buckets[ERole.PERSONAL_ASSISTANT] ?? []).join(
      ', ',
    ),
    specialAssistantFullNames: (buckets[ERole.SPECIAL_ASSISTANT] ?? []).join(
      ', ',
    ),
    delegatedAuthorityFullNames: (
      buckets[ERole.DELEGATED_AUTHORITY] ?? []
    ).join(', '),
    officeManagerFullNames: (buckets[ERole.OFFICE_MANAGER] ?? []).join(', '),
  };
}

export function divisionPersonnelFromRoleBuckets(
  buckets: Record<ERole, string[]>,
): Record<string, unknown> {
  return {
    managingDirectorFullName: (buckets[ERole.MANAGING_DIRECTOR] ?? [])[0] ?? '',
    personalAssistantFullNames: (buckets[ERole.PERSONAL_ASSISTANT] ?? []).join(
      ', ',
    ),
    officeManagerFullNames: (buckets[ERole.OFFICE_MANAGER] ?? []).join(', '),
  };
}

export function departmentPersonnelFromRoleBuckets(
  buckets: Record<ERole, string[]>,
): Record<string, unknown> {
  return {
    headOfDepartmentFullName:
      (buckets[ERole.HEAD_OF_DEPARTMENT_OR_MANAGEMENT_UNIT] ?? [])[0] ?? '',
    personalAssistantFullNames: (buckets[ERole.PERSONAL_ASSISTANT] ?? []).join(
      ', ',
    ),
    officeManagerFullNames: (buckets[ERole.OFFICE_MANAGER] ?? []).join(', '),
  };
}
