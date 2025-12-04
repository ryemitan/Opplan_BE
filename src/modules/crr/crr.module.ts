import { Module } from '@nestjs/common';
import { SequelizeModule } from '@nestjs/sequelize';
import { CrrDomain } from '@common/database/models/crr-domain.model';
import { CrrSubcategory } from '@common/database/models/crr-subcategory.model';
import { CrrSubcategoryVersion } from '@common/database/models/crr-subcategory-version.model';
import { CrrService } from './crr.service';
import { CrrDomainRepository } from './repositories/crr-domain.repository';
import { CrrSubcategoryRepository } from './repositories/crr-subcategory.repository';
import { CrrSubcategoryVersionRepository } from './repositories/crr-subcategory-version.repository';
import { CrrController } from './crr.controller';
import { UserModule } from '@modules/user/user.module';
import { FileModule } from '@modules/file/file.module';

@Module({
  imports: [
    SequelizeModule.forFeature([
      CrrDomain,
      CrrSubcategory,
      CrrSubcategoryVersion,
    ]),
    UserModule,
    FileModule,
  ],
  providers: [
    CrrService,
    CrrDomainRepository,
    CrrSubcategoryRepository,
    CrrSubcategoryVersionRepository,
  ],
  controllers: [CrrController],
  exports: [],
})
export class CrrModule {}
