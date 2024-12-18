import { PostgresAbstractRepository } from '@common/helpers/postgres-abstract.repository';
import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { OpAttachment } from '@common/database/models/op-attachment.model';

@Injectable()
export class OpAttachmentRepository extends PostgresAbstractRepository<OpAttachment> {
  constructor(
    @InjectModel(OpAttachment)
    private readonly opAttachmentModel: typeof OpAttachment,
  ) {
    super(opAttachmentModel);
  }
}
