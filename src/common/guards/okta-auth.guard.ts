import { RoleAssignment } from '@common/database/models/role-assignment.model';
import { UserRole } from '@common/database/models/user-role.model';
import { ENodeEnv } from '@common/enums/node-env.enum';
import { USER_ERROR_VOCABULARY } from '@common/error-vocabularies/user.error.vocabulary';
import { TExtendedRequest } from '@common/types/extended-request.type';
import { AppConfigService } from '@modules/app-config/app-config.service';
import { UserRepository } from '@modules/user/user.repository';
import {
  CanActivate,
  ExecutionContext,
  forwardRef,
  Inject,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import * as OktaJwtVerifier from '@okta/jwt-verifier';
import { AuditLogService } from '@modules/audit-log/audit-log.service';
import { EAuditAction } from '@modules/audit-log/enums/audit-action.enum';
import { EAuditEntity } from '@modules/audit-log/enums/audit-entity.enum';
import {
  buildUserAssignmentMetadata,
  getDistinctActorRolesFromUser,
} from '@modules/audit-log/helpers/user-audit-context.helper';
import { User } from '@common/database/models/user.model';

@Injectable()
export class OktaAuthGuard implements CanActivate {
  private oktaVerifier: OktaJwtVerifier;

  constructor(
    private readonly config: AppConfigService,
    private readonly userRepository: UserRepository,
    @Inject(forwardRef(() => AuditLogService))
    private readonly auditLogService: AuditLogService,
  ) {
    this.oktaVerifier = new OktaJwtVerifier({
      issuer: this.config.oktaIssuer,
      clientId: this.config.oktaClientId,
    });
  }

  private replaceDomain(email: string, newDomain: string): string {
    // Convert the email to lowercase
    const lowerCaseEmail = email.toLowerCase();

    // Split the lowercase email address at the '@' symbol
    const [username, _] = lowerCaseEmail.split('@');

    // Return the username combined with the new domain
    return `${username}@${newDomain}`;
  }

  private recordFailedLogin(email: string | undefined, reason: string) {
    if (!email) {
      return;
    }
    try {
      this.auditLogService.logAction({
        actionType: EAuditAction.FAILED_LOGIN,
        entityType: EAuditEntity.AUTHENTICATION,
        entityId: email,
        entityName: email,
        actor: { id: 0, email },
        metadata: {},
        extra: { reason },
      });
    } catch {
      // never let audit logging break the auth flow
    }
  }

  async canActivate(context: ExecutionContext) {
    const request = context.switchToHttp().getRequest<TExtendedRequest>();
    const authHeader = request.headers['authorization'];

    if (!authHeader) {
      throw new UnauthorizedException();
    }

    const token = authHeader.replace('Bearer ', '');
    console.log('token\n', token);
    let payload: Awaited<ReturnType<OktaJwtVerifier['verifyAccessToken']>>;
    try {
      payload = await this.oktaVerifier.verifyAccessToken(
        token,
        this.config.oktaAudience,
      );
    } catch (error) {
      this.recordFailedLogin(undefined, 'invalid_or_expired_token');
      throw error;
    }

    const candidateEmail =
      this.config.appEnv === ENodeEnv.PRODUCTION
        ? this.replaceDomain(payload.claims.sub, 'afreximbank.com')
        : payload.claims.sub;

    const user = await this.userRepository.findOneByEmail({
      email: candidateEmail,
      include: [
        {
          model: UserRole,
          required: true,
          include: [RoleAssignment],
        },
      ],
    });

    if (!user) {
      this.recordFailedLogin(candidateEmail, 'user_not_found_or_inactive');
      throw new UnauthorizedException(
        USER_ERROR_VOCABULARY.USER_DOES_NOT_EXIST_IN_SYSTEM_OR_INACTIVE,
      );
    }

    const authTime = (payload.claims as Record<string, unknown>)
      .auth_time as number;
    const storedAuthTime =
      user.currentAuthTime !== null ? Number(user.currentAuthTime) : null;

    if (storedAuthTime !== null && authTime < storedAuthTime) {
      this.recordFailedLogin(user.email, 'user_logged_in_elsewhere');
      throw new UnauthorizedException(
        USER_ERROR_VOCABULARY.USER_LOGGED_IN_ELSEWHERE,
      );
    }

    let isNewLogin = false;
    if (storedAuthTime === null || authTime > storedAuthTime) {
      isNewLogin = true;
      if (storedAuthTime !== null) {
        context
          .switchToHttp()
          .getResponse()
          .setHeader('X-Previous-Session-Terminated', 'true');
      }
      await user.update({ currentAuthTime: authTime });
    }

    const userData = user.toJSON();

    request.user = { ...userData, token };

    if (isNewLogin) {
      try {
        this.auditLogService.logAction({
          actionType: EAuditAction.LOGIN,
          entityType: EAuditEntity.AUTHENTICATION,
          entityId: user.id,
          entityName: `${user.firstName} ${user.lastName}`.trim(),
          actor: {
            id: user.id,
            firstName: user.firstName,
            lastName: user.lastName,
            email: user.email,
          },
          actorRoles: getDistinctActorRolesFromUser(user as User),
          metadata: buildUserAssignmentMetadata(user as User),
        });
      } catch {
        // never let audit logging break auth
      }
    }

    return true;
  }
}
