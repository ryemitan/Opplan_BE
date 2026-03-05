import { Injectable, NotFoundException } from '@nestjs/common';
import { PostgresAbstractRepository } from '@common/helpers/postgres-abstract.repository';
import { InjectModel } from '@nestjs/sequelize';
import { UploadedFile } from '@common/database/models/uploaded-file.model';
import { EFileType } from '@modules/file/enums/file-type.enum';

@Injectable()
export class UploadedFileRepository extends PostgresAbstractRepository<UploadedFile> {
  constructor(
    @InjectModel(UploadedFile)
    private readonly uploadedFileModel: typeof UploadedFile,
  ) {
    super(uploadedFileModel);
  }

  async findUserGuide(): Promise<Partial<UploadedFile>> | undefined {
    const userGuide = await this.uploadedFileModel.findOne({
      where: { fileType: EFileType.USER_GUIDE },
    });
    return userGuide;
  }

  async storeUploadedFile(data: Partial<UploadedFile>): Promise<void> {
    const existing = await this.uploadedFileModel.findOne({
      where: { objectKey: data.objectKey },
    });

    if (existing) {
      await existing.update(data);
    } else {
      await this.uploadedFileModel.create(data);
    }
  }

  async deleteUserGuideMeta(): Promise<void> {
    await this.uploadedFileModel.destroy({
      where: { fileType: EFileType.USER_GUIDE },
    });
  }
}
