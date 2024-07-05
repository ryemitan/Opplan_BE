import { Module } from '@nestjs/common';
import { UserModule } from '@modules/user/user.module';
import { ConfigModule } from '@nestjs/config';
import configurationLoader from '@modules/app-config/configuration-loader';
import { AppConfigModule } from '@modules/app-config/app-config.module';
import { AppLoggerModule } from '@modules/app-logger/app-logger.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      load: [configurationLoader],
    }),
    AppConfigModule,
    AppLoggerModule,
    UserModule,
  ],
})
export class AppModule {}
