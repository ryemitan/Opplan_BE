import { HttpException, Injectable } from '@nestjs/common';
import { AppConfigService } from '@modules/app-config/app-config.service';
import { AppLogger } from '@modules/app-logger/app-logger.service';
import { GenerateImageDto } from '@modules/dashboard/dto/generate-image.dto';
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

    // DEBUG
    this.logger.log('DEBUG getCSRFToken response status', {
      status: response?.status,
      statusText: response?.statusText,
      url: (response as any)?.url,
    });
    const respHeaders: Record<string, string> = {};
    response?.headers.forEach((v, k) => {
      respHeaders[k] = v;
    });
    this.logger.log('DEBUG getCSRFToken response headers', respHeaders);

    return {
      cookie: response.headers.get('set-cookie')?.split(';')[0],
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
    const { url } = this.config.supersetConfig;
    myHeaders.append('X-CSRFToken', csrfToken);
    myHeaders.append('Cookie', cookie);
    myHeaders.append('Content-Type', 'application/json');
    myHeaders.append('Authorization', `Bearer ${accessToken}`);
    myHeaders.append('Referer', url);

    const username = email.split('@')[0];

    // DEBUG
    this.logger.log('DEBUG: getGuestToken headers', myHeaders);
    this.logger.log('DEBUG: getGuestToken username', username);
    this.logger.log('DEBUG: getGuestToken resources', resources);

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

    // DEBUG
    this.logger.log('DEBUG getGuestToken response status', {
      status: response?.status,
      statusText: response?.statusText,
      url: (response as any)?.url,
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

  async generateImage(data: GenerateImageDto, token: string) {
    return this.pdfService.generateImagePdf(data, token);
  }

  async getImageByFilename(filename: string) {
    return this.pdfService.getImagePdfByFilename(filename);
  }
}
