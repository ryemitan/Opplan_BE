import { ConfigurableModuleBuilder } from '@nestjs/common';
import { IEmailModuleOptions } from '@common/email/interfaces/email-module-options.interface';

export const { ConfigurableModuleClass, MODULE_OPTIONS_TOKEN } =
  new ConfigurableModuleBuilder<IEmailModuleOptions>()
    .setClassMethodName('forRoot')
    .setExtras({
      isGlobal: true,
    })
    .build();
