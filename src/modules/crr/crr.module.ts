import { Module } from '@nestjs/common';
import { SequelizeModule } from '@nestjs/sequelize';
import { CrrDomain } from '@common/database/models/crr-domain.model';
import { CrrSubcategory } from '@common/database/models/crr-subcategory.model';
import { CrrGlSubheadVersion } from '@common/database/models/crr-gl-subhead-version.model';
import { CrrService } from './crr.service';
import { CrrDomainRepository } from './repositories/crr-domain.repository';
import { CrrSubcategoryRepository } from './repositories/crr-subcategory.repository';
import { CrrGlSubheadVersionRepository } from './repositories/crr-gl-subhead-version.repository';
import { CrrController } from './crr.controller';
import { UserModule } from '@modules/user/user.module';
import { FileModule } from '@modules/file/file.module';
import { CrrGlSubhead } from '@common/database/models/crr-gl-subhead.model';
import { CrrGlSubheadRepository } from './repositories/crr-gl-subhead.repository';

@Module({
  imports: [
    SequelizeModule.forFeature([
      CrrDomain,
      CrrSubcategory,
      CrrGlSubhead,
      CrrGlSubheadVersion,
    ]),
    UserModule,
    FileModule,
  ],
  providers: [
    CrrService,
    CrrDomainRepository,
    CrrSubcategoryRepository,
    CrrGlSubheadRepository,
    CrrGlSubheadVersionRepository,
  ],
  controllers: [CrrController],
  exports: [],
})
export class CrrModule {}
