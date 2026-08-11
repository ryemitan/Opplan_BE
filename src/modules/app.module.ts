import { databaseModels } from '@common/database/models';
import { AppConfigService } from '@modules/app-config/app-config.service';
import { JobTitleModule } from '@modules/job-title/job-title.module';
import { ReviewFeedbackModule } from '@modules/review-feedback/review-feedback.module';
import { RoleAssignmentModule } from '@modules/role-assignment/role-assignment.module';
import { OperationalPlanReviewModule } from '@modules/operational-plan-review/operational-plan-review.module';
import { UserRoleModule } from '@modules/user-role/user-role.module';
import { Module } from '@nestjs/common';
import { UserModule } from '@modules/user/user.module';
import { ConfigModule } from '@nestjs/config';
import { AppConfigModule } from '@modules/app-config/app-config.module';
import { AppLoggerModule } from '@modules/app-logger/app-logger.module';
import { MongooseModule } from '@nestjs/mongoose';
import { SequelizeModule } from '@nestjs/sequelize';
import { ClusterModule } from '@modules/cluster/cluster.module';
import { DivisionModule } from '@modules/division/division.module';
import { DepartmentModule } from '@modules/department/department.module';
import { EntityConversionModule } from '@modules/entity-conversion/entity-conversion.module';
import { loadConfig } from '@modules/app-config/configuration-loader';
import * as fs from 'fs';
import { ENodeEnv } from '@common/enums/node-env.enum';
import { VersionModule } from '@modules/version/version.module';
import { OperationPlanModule } from '@modules/operation-plan/operation-plan.module';
import { OperationPlanArchiveModule } from '@modules/operation-plan-archive/operation-plan-archive.module';
import { EmailModule } from '@common/email/email.module';
import {
  EmailServiceToUse,
  IEmailModuleOptions,
} from '@common/email/interfaces/email-module-options.interface';
import { UnitModule } from './unit/unit.module';
import { FileModule } from '@modules/file/file.module';
import * as path from 'node:path';
import { AWS_REGION } from '@common/constanst/constants';
import { AssessmentLevelModule } from '@modules/assessment-level/assessment.level.module';
import { ObjectiveModule } from '@modules/objective/objective.module';
import { ScheduleModule } from '@nestjs/schedule';
import { TargetTypeModule } from '@modules/target-type/target-type.module';
import { MeasureModule } from '@modules/measure/measure.module';
import { OperationPlanToMeasureModule } from '@modules/operation-plan-to-measure/operation-plan-to-measure.module';
import { OperationPlanComponentModule } from '@modules/operation-plan-components/operation-plan-component.module';
import { OperationalPlanVersionModule } from '@modules/operational-plan-version/operational-plan-version.module';
import { SharedModule } from '@modules/shared/shared.module';
import { PdfModule } from '@modules/pdf/pdf.module';
import { ProgressReportingModule } from '@modules/progress-reporting/progress-reporting.module';
import { DashboardModule } from '@modules/dashboard/dashboard.module';
import { OPRedisModule } from '@modules/redis/redis.module';
import { EventEmitterModule } from '@nestjs/event-emitter';
import { OPRecallModule } from './operation-plan-recall/operational-plan-recall.module';
import { FAQModule } from './faq/faq.module';
import { SystemModule } from '@modules/system/system.module';
import { ObjectiveDataModule } from './objective/objective-data.module';
import { WorkProgramModule } from './work-program/work-program.module';
import { WorkEntityModule } from './work-entity/work-entity.module';
import { DataChangeRequestModule } from './data-change-request/data-change-request.module';
import { CrrModule } from './crr/crr.module';
import { SubsidiaryModule } from './subsidiary/subsidiary.module';
import { AuditLogModule } from '@modules/audit-log/audit-log.module';
import { OpPlanTemplateModule } from '@modules/op-plan-template/op-plan-template.module';
import { TierModule } from '@modules/tier/tier.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      load: [() => loadConfig()],
    }),
    MongooseModule.forRootAsync({
      useFactory: async (appConfigService: AppConfigService) => ({
        uri: appConfigService.mongoConfig,
      }),
      inject: [AppConfigService],
    }),
    SequelizeModule.forRootAsync({
      imports: [ConfigModule],
      useFactory: async (appConfigService: AppConfigService) => {
        const caCertPath = '../../global-bundle.pem';

        return {
          dialect: 'postgres',
          host: appConfigService.postgresConfig.host,
          port: appConfigService.postgresConfig.port,
          username: appConfigService.postgresConfig.username,
          password: appConfigService.postgresConfig.password,
          database: appConfigService.postgresConfig.database,
          logging: appConfigService.postgresConfig.logging,
          models: databaseModels,
          dialectOptions: [
            ENodeEnv.PRODUCTION,
            ENodeEnv.DEVELOP,
            ENodeEnv.STAGING,
            ENodeEnv.TESTING,
          ].includes(appConfigService.appEnv)
            ? {
                ssl: {
                  require: true,
                  rejectUnauthorized: false,
                  ca: fs.existsSync(caCertPath)
                    ? fs.readFileSync(caCertPath).toString()
                    : null,
                },
              }
            : null,
        };
      },
      inject: [AppConfigService],
    }),
    EmailModule.forRootAsync({
      useFactory: (appConfigService: AppConfigService) => {
        const serviceToUse =
          appConfigService.appEnv === ENodeEnv.PRODUCTION
            ? EmailServiceToUse.SES
            : EmailServiceToUse.SMTP;

        const templatesBasePath = path.resolve(
          __dirname,
          '..',
          '..',
          'assets',
          'email-templates',
        );

        return {
          serviceToUse,
          ses: {
            ...appConfigService.sesConfig,
            region: AWS_REGION,
          },
          smtp: appConfigService.mailingSmtpConfig,
          emailTemplates: {
            baseDirPath: templatesBasePath,
            templateFilesNames: {
              opPlanIsReadyForReview: 'OPIsReadyForReviewEmail.ejs',
              opPlanIsApproved: 'OPIsApprovedEmail.ejs',
              opPlanIsRejected: 'OPIsRejectedEmail.ejs',
              opIsCleared: 'OPIsClearedEmail.ejs',
              opIsReopened: 'OpIsReopenedEmail.ejs',
              responseToFeedback: 'ResponseToFeedbackEmail.ejs',
              commentDirectInteractionGrouped:
                'CommentDirectInteractionGroupedEmail.ejs',
            },
          },
        } satisfies IEmailModuleOptions;
      },
      inject: [AppConfigService],
    }),
    ScheduleModule.forRoot(),
    OPRedisModule,
    AppConfigModule,
    AppLoggerModule,
    UserModule,
    ClusterModule,
    DivisionModule,
    DepartmentModule,
    EntityConversionModule,
    JobTitleModule,
    OperationPlanModule,
    OperationPlanArchiveModule,
    VersionModule,
    UserRoleModule,
    OperationalPlanReviewModule,
    RoleAssignmentModule,
    FAQModule,
    FileModule,
    UnitModule,
    ReviewFeedbackModule,
    AssessmentLevelModule,
    ObjectiveModule,
    TargetTypeModule,
    MeasureModule,
    OperationPlanToMeasureModule,
    OperationPlanComponentModule,
    OperationalPlanVersionModule,
    OPRecallModule,
    SharedModule,
    PdfModule,
    ProgressReportingModule,
    DashboardModule,
    EventEmitterModule.forRoot(),
    SystemModule,
    ObjectiveDataModule,
    WorkProgramModule,
    WorkEntityModule,
    DataChangeRequestModule,
    CrrModule,
    SubsidiaryModule,
    AuditLogModule,
    OpPlanTemplateModule,
    TierModule,
  ],
})
export class AppModule {}
