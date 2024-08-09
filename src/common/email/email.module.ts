import { Module } from '@nestjs/common';
import { EmailService } from '@common/email/services/email/email.service';
import { ConfigurableModuleClass } from '@common/email/config-module/config.module';

@Module({
  providers: [EmailService],
  exports: [EmailService],
})
export class EmailModule extends ConfigurableModuleClass {}
