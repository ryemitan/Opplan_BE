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
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import * as OktaJwtVerifier from '@okta/jwt-verifier';

@Injectable()
export class OktaAuthGuard implements CanActivate {
  private oktaVerifier: OktaJwtVerifier;

  constructor(
    private readonly config: AppConfigService,
    private readonly userRepository: UserRepository,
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

  async canActivate(context: ExecutionContext) {
    const request = context.switchToHttp().getRequest<TExtendedRequest>();
    const authHeader = request.headers['authorization'];

    if (!authHeader) {
      throw new UnauthorizedException();
    }

    const token = authHeader.replace('Bearer ', '');
    const payload = await this.oktaVerifier.verifyAccessToken(
      token,
      this.config.oktaAudience,
    );

    const user = await this.userRepository.findOneByEmail({
      email:
        this.config.appEnv === ENodeEnv.PRODUCTION
          ? this.replaceDomain(payload.claims.sub, 'afreximbank.com')
          : payload.claims.sub,
      include: [
        {
          model: UserRole,
          required: true,
          include: [RoleAssignment],
        },
      ],
    });

    if (!user) {
      throw new UnauthorizedException(
        USER_ERROR_VOCABULARY.USER_DOES_NOT_EXIST_IN_SYSTEM_OR_INACTIVE,
      );
    }

    const authTime = (payload.claims as Record<string, unknown>)
      .auth_time as number;
    const storedAuthTime =
      user.currentAuthTime !== null ? Number(user.currentAuthTime) : null;

    if (storedAuthTime !== null && authTime < storedAuthTime) {
      throw new UnauthorizedException(
        USER_ERROR_VOCABULARY.USER_LOGGED_IN_ELSEWHERE,
      );
    }

    if (storedAuthTime === null || authTime > storedAuthTime) {
      await user.update({ currentAuthTime: authTime });
    }

    const userData = user.toJSON();

    if (
      request.url.includes('v1/pdf/generate') ||
      request.url.includes('/v1/operation-plan') ||
      request.url.includes('/v1/dashboard/image') ||
      request.url.includes('/v1/work-program')
    ) {
      request.user = { ...userData, token };
    } else {
      request.user = userData;
    }

    return true;
  }
}
