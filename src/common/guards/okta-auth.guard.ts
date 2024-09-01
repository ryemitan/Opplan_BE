import { TEMPORARY_TOKENS } from '@common/constanst/constants';
import { RoleAssignment } from '@common/database/models/role-assignment.model';
import { UserRole } from '@common/database/models/user-role.model';
import { User } from '@common/database/models/user.model';
import { USER_ERROR_VOCABULARY } from '@common/error-vocabularies/user.error.vocabulary';
import { TExtendedRequest } from '@common/types/extended-request.type';
import { AppConfigService } from '@modules/app-config/app-config.service';
import { ERole } from '@modules/user-role/enums/role.enum';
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

  async canActivate(context: ExecutionContext) {
    const request = context.switchToHttp().getRequest<TExtendedRequest>();
    const authHeader = request.headers['authorization'];
    if (!authHeader) {
      throw new UnauthorizedException();
    }

    const token = authHeader.replace('Bearer ', '');

    if (TEMPORARY_TOKENS.has(token)) {
      request.user = {
        roles: [{ role: ERole.PLATFORM_ADMINISTRATOR }] as unknown as UserRole,
      } as unknown as User;

      return true;
    }

    const payload = await this.oktaVerifier.verifyAccessToken(
      token,
      this.config.oktaAudience,
    );

    // console.log(' >>>> payload ------------------------> ', payload);
    
    /*const user = await this.userRepository.findOneByEmail({
      email: payload.claims.sub,
      include: [
        {
          model: UserRole,
          required: true,
          include: [RoleAssignment],
        },
      ],
    });*/

    const user = await this.userRepository.findOneByEmail({
      email: this.replaceDomain(payload.claims.sub, "afreximbank.com"),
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

    request.user = user.toJSON();

    return true;
  }

  private replaceDomain(email: string, newDomain: string): string {
    // Convert the email to lowercase
    const lowerCaseEmail = email.toLowerCase();

    // Split the lowercase email address at the '@' symbol
    const [username, _] = lowerCaseEmail.split('@');

    // Return the username combined with the new domain
    return `${username}@${newDomain}`;
  }
}
