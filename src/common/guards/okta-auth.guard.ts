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
    const token = request.headers['authorization'].replace('Bearer ', '');

    const payload = await this.oktaVerifier.verifyAccessToken(
      token,
      this.config.oktaAudience,
    );
    const user = await this.userRepository.findOneByEmail(payload.claims.sub);

    if (!user) {
      throw new UnauthorizedException();
    }

    request.user = user.toJSON();

    return true;
  }
}
