import { HttpException, Injectable } from '@nestjs/common';
import { AppConfigService } from '@modules/app-config/app-config.service';
import { AppLogger } from '@modules/app-logger/app-logger.service';
import { GetImageDto } from '@modules/dashboard/dto/get-image.dto';
import { PdfService } from '@modules/pdf/pdf.service';
import { Readable } from 'stream';
import { ENodeEnv } from '@common/enums/node-env.enum';
import * as fs from 'fs';
import { User } from '@common/database/models/user.model';

@Injectable()
export class DashboardService {
  constructor(
    private readonly logger: AppLogger,
    private readonly config: AppConfigService,
    private readonly pdfService: PdfService,
  ) {}

  private async getAccessToken(email: string): Promise<string> {
    const { url, password, apiToken, provider } = this.config.supersetConfig;
    const headers = new Headers();
    headers.append('Content-Type', 'application/json');
    headers.append('X-App-Token', apiToken);

    const response = await fetch(`${url}/api/v1/security/login`, {
      method: 'POST',
      headers: headers,
      body: JSON.stringify({
        username: email,
        password: password,
        provider: provider,
        refresh: true,
      }),
    });
    return (await response.json()).access_token;
  }

  private async getCSRFToken(
    accessToken: string,
  ): Promise<{ cookie: string; csrfToken: string }> {
    const myHeaders = new Headers();
    myHeaders.append('Authorization', `Bearer ${accessToken}`);

    const { url } = this.config.supersetConfig;
    const response = await fetch(`${url}/api/v1/security/csrf_token/`, {
      method: 'GET',
      headers: myHeaders,
    });

    return {
      cookie: response.headers.get('set-cookie').split(';')[0],
      csrfToken: (await response.json()).result,
    };
  }

  private async getGuestToken(
    accessToken: string,
    csrfToken: string,
    cookie: string,
    email: string,
    resources: { id: string; type: string }[],
  ) {
    const myHeaders = new Headers();
    myHeaders.append('X-CSRFToken', csrfToken);
    myHeaders.append('Cookie', cookie);
    myHeaders.append('Content-Type', 'application/json');
    myHeaders.append('Authorization', `Bearer ${accessToken}`);

    const { url } = this.config.supersetConfig;
    const username = email.split('@')[0];
    const response = await fetch(`${url}/api/v1/security/guest_token/`, {
      method: 'POST',
      headers: myHeaders,
      body: JSON.stringify({
        resources,
        rls: [],
        user: {
          username,
          email,
        },
      }),
    });

    return (await response.json()).token;
  }

  async getTokens(ids: string[], user: User) {
    try {
      const resources = ids.map((id) => ({ id, type: 'dashboard' }));
      const accessToken = await this.getAccessToken(user.email);
      const { csrfToken, cookie } = await this.getCSRFToken(accessToken);
      const guestToken = await this.getGuestToken(
        accessToken,
        csrfToken,
        cookie,
        user.email,
        resources,
      );

      return { accessToken, guestToken };
    } catch (error) {
      this.logger.error('ERROR_WHILE_SUPERSET_TOKEN_GENERATION', error);
      throw new HttpException('Error while token generation', 500);
    }
  }

  async getImage(data: GetImageDto, token: string) {
    const { global_filters, local_filters } = data;
    const filters = [];

    if (global_filters) {
      filters.push(`global_filters=${global_filters}`);
    }

    if (local_filters) {
      filters.push(`local_filters=${local_filters}`);
    }

    const link =
      global_filters || local_filters
        ? `${this.config.clientUrl}/dashboard/preview-content?for=image&${filters.join('&')}`
        : '${this.config.clientUrl}/dashboard/preview-content?for=pdf';

    const imageBuffer = await this.pdfService.generateImagePdf({
      link,
      token,
      landscape: false,
      image: true,
      selector: '#dashboard-preview',
    });

    // @ts-expect-error unreachable code
    const base64 = Buffer.from(imageBuffer).toString('base64');

    if (this.config.appEnv === ENodeEnv.LOCAL) {
      fs.writeFileSync(`${data.filename}.png`, base64, 'base64');
      return 'Image generated';
    }

    return Readable.from(base64);
  }
}
