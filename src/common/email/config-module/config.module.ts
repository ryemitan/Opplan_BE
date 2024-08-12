import { ConfigurableModuleBuilder } from '@nestjs/common';
import { IEmailModuleOptions } from '@common/email/interfaces/email-module-options.interface';

export const {
  ConfigurableModuleClass,
  MODULE_OPTIONS_TOKEN,
  OPTIONS_TYPE,
  ASYNC_OPTIONS_TYPE,
} = new ConfigurableModuleBuilder<IEmailModuleOptions>()
  .setClassMethodName('forRoot')
  .build();
