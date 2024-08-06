import { RoleAssignment } from '@common/database/models/role-assignment.model';
import { UserRole } from '@common/database/models/user-role.model';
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
      email: payload.claims.sub,
      include: [
        {
          model: UserRole,
          required: true,
          include: [RoleAssignment],
        },
      ],
    });

    if (!user) {
      throw new UnauthorizedException();
    }

    request.user = user.toJSON();

    return true;
  }
}
