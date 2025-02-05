import { PostgresAbstractRepository } from '@common/helpers/postgres-abstract.repository';
import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { OpAttachment } from '@common/database/models/op-attachment.model';
import { Transaction } from 'sequelize';

@Injectable()
export class OpAttachmentRepository extends PostgresAbstractRepository<OpAttachment> {
  constructor(
    @InjectModel(OpAttachment)
    private readonly opAttachmentModel: typeof OpAttachment,
  ) {
    super(opAttachmentModel);
  }

  async findAllByOpId(opId: string, transaction?: Transaction) {
    return this.opAttachmentModel.findAll({
      transaction,
      where: { documentId: opId },
      attributes: [
        'id',
        'documentId',
        'filename',
        'createdAt',
      ] satisfies (keyof OpAttachment)[],
      order: [['createdAt', 'DESC']],
    });
  }
}
