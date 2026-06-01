import { Injectable } from '@nestjs/common';
import { User } from '@common/database/models/user.model';
import { UserRepository } from '@modules/user/user.repository';
import { getDistinctActorRolesFromUser } from '@modules/audit-log/helpers/user-audit-context.helper';
import { IAuditLogBasePayload } from '@modules/audit-log/interfaces/seq.interface';

export type TAuditActorContext = {
  actor: IAuditLogBasePayload['actor'];
  actorRoles?: string[];
};

@Injectable()
export class AuditActorContextService {
  constructor(private readonly userRepository: UserRepository) {}

  /**
   * Builds actor + actorRoles for Seq. Loads role enums from DB when the
   * session user was not hydrated with `roles`.
   */
  async forUser(user?: User | null): Promise<TAuditActorContext | null> {
    if (!user?.id) {
      return null;
    }

    let resolved = user;
    const hasRoleGraph =
      Array.isArray(user.roles) &&
      user.roles.some(
        (r) => r && typeof (r as { role?: string }).role === 'string',
      );

    if (!hasRoleGraph) {
      const loaded = await this.userRepository.findByIdWithRoleEnums(user.id);
      if (loaded) {
        resolved = loaded;
      }
    }

    const roles = getDistinctActorRolesFromUser(resolved);

    return {
      actor: {
        id: resolved.id,
        firstName: resolved.firstName,
        lastName: resolved.lastName,
        email: resolved.email,
      },
      actorRoles: roles.length ? roles : undefined,
    };
  }
}
