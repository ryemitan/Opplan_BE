import * as fs from 'fs';
import '@common/helpers/setup-aliases';
import { NestFactory } from '@nestjs/core';
import * as bodyParser from 'body-parser';
import { AppModule } from '@modules/app.module';
import { ConfigService } from '@nestjs/config';
import { AppLogger } from '@modules/app-logger/app-logger.service';
import { ValidationPipe, VersioningType } from '@nestjs/common';
import { ENodeEnv } from '@common/enums/node-env.enum';
import {
  DocumentBuilder,
  SwaggerCustomOptions,
  SwaggerModule,
} from '@nestjs/swagger';
import { duplicateErrors } from '@common/validation/validate-errors';
import { SYSTEM_ERROR_VOCABULARY } from '@common/error-vocabularies/system.error.vocabulary';
import { AllExceptionsFilter } from '@common/exception-filters/app.exception-filter';
import { PaginationOutputEntity } from '@common/entities/pagination-output.entity';
import { MAX_JSON_PAYLOAD_SIZE_MB } from '@common/constanst/constants';

const API_SERVER_KEY = './certs/api-server-key.pem';
const API_SERVER_CERT = './certs/api-server-cert.pem';

(async () => {
  const app = await NestFactory.create(AppModule, {
    bufferLogs: true,
    httpsOptions:
      fs.existsSync(API_SERVER_KEY) && fs.existsSync(API_SERVER_CERT)
        ? {
            key: fs.readFileSync(API_SERVER_KEY),
            cert: fs.readFileSync(API_SERVER_CERT),
          }
        : null,
  });

  app.enableVersioning({ type: VersioningType.URI, defaultVersion: '1' });
  app.useGlobalPipes(
    new ValidationPipe({
      transform: true,
      whitelist: true,
      forbidNonWhitelisted: true,
    }),
  );
  app.useGlobalFilters(new AllExceptionsFilter());

  const configService = app.get(ConfigService);
  const logger = app.get(AppLogger);
  const port = configService.get('app.port');
  const apiEnv = configService.get('app.env') || ENodeEnv.LOCAL;
  const apiUrl = configService.get('app.apiUrl');
  const swaggerApiUrl =
    apiEnv === ENodeEnv.LOCAL ? `${apiUrl}:${port}` : apiUrl;

  process.on('unhandledRejection', (reason) => {
    logger.error('unhandledRejection', reason);
  });

  process.on('uncaughtException', (reason) => {
    logger.error('uncaughtException', reason);
  });

  if (apiEnv !== ENodeEnv.PRODUCTION) {
    const OPEN_API_URL = 'docs';
    const customOptions: SwaggerCustomOptions = {
      swaggerOptions: {
        persistAuthorization: true,
      },
      jsonDocumentUrl: `${OPEN_API_URL}/swagger.json`,
      yamlDocumentUrl: `${OPEN_API_URL}/swagger.yaml`,
    };

    const options = new DocumentBuilder()
      .setTitle('Operation plan API')
      .setDescription('Plan API')
      .setVersion('1.0')
      .addBearerAuth({
        type: 'http',
        scheme: 'Bearer',
        bearerFormat: 'JWT',
        name: 'JWT',
        description: 'Enter JWT token',
        in: 'header',
      })
      .addServer(swaggerApiUrl)
      .build();
    const document = SwaggerModule.createDocument(app, options, {
      extraModels: [PaginationOutputEntity],
    });
    SwaggerModule.setup(`/${OPEN_API_URL}`, app, document, customOptions);
  }

  if (configService.get('app.logging')) {
    app.useLogger(logger);
  }

  if (duplicateErrors.length > 0) {
    throw new Error(
      `${SYSTEM_ERROR_VOCABULARY.DUPLICATE_ERROR_CODE.message} ${JSON.stringify(duplicateErrors)}`,
    );
  }

  app.enableCors();

  app.use(bodyParser.json({ limit: MAX_JSON_PAYLOAD_SIZE_MB }));
  app.use(
    bodyParser.urlencoded({ limit: MAX_JSON_PAYLOAD_SIZE_MB, extended: true }),
  );

  await app.listen(port);

  const appUrl = (await app.getUrl()).replace('[::1]', 'localhost');

  logger.log(`The server is running on ${appUrl}`);
})();
