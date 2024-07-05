import '@common/helpers/setup-aliases';
import { NestFactory } from '@nestjs/core';
import { AppModule } from '@modules/app.module';
import { ConfigService } from '@nestjs/config';
import { AppLogger } from '@modules/app-logger/app-logger.service';
import { ValidationPipe } from '@nestjs/common';
import { ENodeEnv } from '@common/enums/node-env.enum';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';

(async () => {
  const app = await NestFactory.create(AppModule, {
    bufferLogs: true,
  });

  app.useGlobalPipes(
    new ValidationPipe({
      transform: true,
      whitelist: true,
      forbidNonWhitelisted: true,
    }),
  );

  const configService = app.get(ConfigService);
  const logger = configService.get('app.logging') ? app.get(AppLogger) : false;
  const port = configService.get('app.port');
  const apiEnv = configService.get('app.env');

  if (apiEnv !== ENodeEnv.PRODUCTION) {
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
      .addServer(`http://localhost:${port}`)
      .build();
    const document = SwaggerModule.createDocument(app, options);
    SwaggerModule.setup('/docs', app, document);
  }

  app.useLogger(logger);
  await app.listen(configService.get('app.port'));
})();
