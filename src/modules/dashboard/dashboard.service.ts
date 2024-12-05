import { HttpException, Injectable } from '@nestjs/common';
import { AppConfigService } from '@modules/app-config/app-config.service';
import { HttpService } from '@nestjs/axios';
import { AppLogger } from '@modules/app-logger/app-logger.service';

@Injectable()
export class DashboardService {
  constructor(
    private readonly logger: AppLogger,
    private readonly config: AppConfigService,
    private readonly httpService: HttpService,
  ) {}

  async getToken(ids: string[]) {
    try {
      const { url, username, password, provider } = this.config.supersetConfig;
      const { access_token } = (
        await this.httpService.axiosRef.request({
          method: 'POST',
          maxBodyLength: Infinity,
          url: `${url}/api/v1/security/login`,
          headers: {
            'Content-Type': 'application/json',
          },
          data: JSON.stringify({
            username,
            password,
            provider,

            refresh: true,
          }),
        })
      ).data;
      const csrfResponse = await this.httpService.axiosRef.request({
        method: 'GET',
        maxBodyLength: Infinity,
        url: `${url}/api/v1/security/csrf_token`,
        headers: {
          Authorization: `Bearer ${access_token}`,
        },
      });
      const resources = ids.map((id) => ({ id, type: 'dashboard' }));
      const result = (
        await this.httpService.axiosRef.request({
          method: 'POST',
          maxBodyLength: Infinity,
          url: `${url}/api/v1/security/guest_token/`,
          headers: {
            'X-CSRFToken': csrfResponse.data.result,
            Cookie: `${csrfResponse.headers['set-cookie'][0].split(';')[0]}`,
            'Content-Type': 'application/json',
            Authorization: `Bearer ${access_token}`,
          },
          data: JSON.stringify({
            resources,
            rls: [],
            user: {
              username,
            },
          }),
        })
      ).data;

      return { guestToken: result.token, accessToken: access_token };
    } catch (error) {
      this.logger.error('ERROR_WHILE_SUPERSET_TOKEN_GENERATION', error);
      throw new HttpException('Error while token generation', 500);
    }
  }
}
