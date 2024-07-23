import { databaseModels } from '@common/database/models';
import { AppConfigService } from '@modules/app-config/app-config.service';
import { JobTitleModule } from '@modules/job-title/job-title.module';
import { Module } from '@nestjs/common';
import { UserModule } from '@modules/user/user.module';
import { ConfigModule } from '@nestjs/config';
import configurationLoader from '@modules/app-config/configuration-loader';
import { AppConfigModule } from '@modules/app-config/app-config.module';
import { AppLoggerModule } from '@modules/app-logger/app-logger.module';
// import { MongooseModule } from '@nestjs/mongoose';
import { SequelizeModule } from '@nestjs/sequelize';
import { ClusterModule } from '@modules/cluster/cluster.module';
import { DivisionModule } from '@modules/division/division.module';
import { DepartmentModule } from '@modules/department/department.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      load: [configurationLoader],
    }),
    // MongooseModule.forRootAsync({
    //   useFactory: async (appConfigService: AppConfigService) => ({
    //     uri: appConfigService.mongoConfig,
    //     serverSelectionTimeoutMS: 5000, // 5 seconds
    //   }),
    //   inject: [AppConfigService],
    // }),
    SequelizeModule.forRootAsync({
      imports: [ConfigModule],
      useFactory: (appConfigService: AppConfigService) => ({
        dialect: 'postgres',
        host: appConfigService.postgresConfig.host,
        port: appConfigService.postgresConfig.port,
        username: appConfigService.postgresConfig.username,
        password: appConfigService.postgresConfig.password,
        database: appConfigService.postgresConfig.database,
        logging: appConfigService.postgresConfig.logging,
        models: databaseModels,
        ssl: true,
        rejectUnauthorized: false,
      }),
      inject: [AppConfigService],
    }),
    AppConfigModule,
    AppLoggerModule,
    UserModule,
    ClusterModule,
    DivisionModule,
    DepartmentModule,
    JobTitleModule,
  ],
})
export class AppModule {}
