import { Module } from '@nestjs/common';
import { SequelizeModule } from '@nestjs/sequelize';
import { FAQ } from '@common/database/models/help-support-faq.model';
import { FAQController } from './faq.controller';
import { FAQService } from './faq.service';
import { FAQRepository } from './faq.repository';

@Module({
  imports: [SequelizeModule.forFeature([FAQ])],
  controllers: [FAQController],
  providers: [FAQService, FAQRepository],
  exports: [FAQService]
})
export class FAQModule {} 