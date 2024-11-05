import { Injectable } from '@nestjs/common';
import { AppConfigService } from '@modules/app-config/app-config.service';
import { HttpService } from '@nestjs/axios';

@Injectable()
export class DashboardService {
  constructor(
    private readonly config: AppConfigService,
    private readonly httpService: HttpService,
  ) {}

  async getToken() {
    const data = {
      url: 'https://superset.inpd.afreximbank.net',
      username: 'frontend_test',
      password: 'VQJbQ7LKFjhbydz6',
      provider: 'db',
      id: '24cd2090-b1ed-4a3d-83f2-41319cd9728d',
      type: 'dashboard',
    };

    const { url, username, password, provider, type, id } = data;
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
    const { result: csrfToken } = (
      await this.httpService.axiosRef.request({
        method: 'GET',
        maxBodyLength: Infinity,
        url: `${url}/api/v1/security/csrf_token/`,
        headers: {
          Authorization: `Bearer ${access_token}`,
        },
      })
    ).data;
  }
}
