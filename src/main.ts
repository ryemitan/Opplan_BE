import '@common/helpers/setup-aliases';
import { NestFactory } from '@nestjs/core';
import { AppModule } from '@modules/app.module';
import { ConfigService } from '@nestjs/config';
import { AppLogger } from '@modules/app-logger/app-logger.service';
import { ValidationPipe } from '@nestjs/common';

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

  app.useLogger(logger);
  await app.listen(configService.get('app.port'));
})();
