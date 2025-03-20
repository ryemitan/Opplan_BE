import { Module } from '@nestjs/common';
import { SequelizeModule } from '@nestjs/sequelize';
import { OPRecallRepository } from './operational-plan-recall.repository';
import { OPRecallService } from './operational-plan-recall.service';
import { OPRecallController } from './operational-plan-recall.controller';
import { OPRecall } from '@common/database/models/operation-plan-recall.model'; 
import { UserModule } from '@modules/user/user.module';

@Module({
  imports: [
    SequelizeModule.forFeature([OPRecall]),
    UserModule
  ],
  controllers: [OPRecallController],
  providers: [OPRecallService, OPRecallRepository],
  exports: [OPRecallService]
})
export class OPRecallModule {}
