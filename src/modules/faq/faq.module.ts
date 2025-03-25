import { Module } from '@nestjs/common';
import { SequelizeModule } from '@nestjs/sequelize';
import { FAQ } from '@common/database/models/help-support-faq.model';
import { FAQController } from './faq.controller';
import { FAQService } from './faq.service';
import { FAQRepository } from './faq.repository';
import { UserModule } from '@modules/user/user.module';
import { AppConfigModule } from '@modules/app-config/app-config.module';

@Module({
    imports: [
      SequelizeModule.forFeature([FAQ]),
      UserModule,
      AppConfigModule
    ],
    providers: [FAQService, FAQRepository],
    controllers: [FAQController],
    exports: [FAQService],
})
export class FAQModule {}