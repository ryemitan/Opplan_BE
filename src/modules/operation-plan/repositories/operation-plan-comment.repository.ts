import { Model, Types } from 'mongoose';
import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { MongoAbstractRepository } from '@common/helpers/mongo-abstract.repository';
import { OperationPlanComment } from '@common/database/schemas/operation-plan-comment.schema';

@Injectable()
export class OperationPlanCommentRepository extends MongoAbstractRepository<OperationPlanComment> {
  constructor(
    @InjectModel(OperationPlanComment.name)
    private readonly commentModel: Model<OperationPlanComment>,
  ) {
    super(commentModel);
  }

  async findVisibleForPlan(planId: string, userId: number) {
    return this.commentModel
      .find({
        planId,
        $or: [
          { visibility: 'published' },
          { visibility: 'draft', authorId: userId },
        ],
      })
      .sort({ createdAt: -1 })
      .lean()
      .exec();
  }

  async promoteDraftsForCopy(
    mainPlanId: string,
    copyObjectId: string,
  ): Promise<{ modifiedCount?: number }> {
    const now = new Date();
    return this.commentModel.updateMany(
      {
        planId: mainPlanId,
        visibility: 'draft',
        draftSourceCopyId: new Types.ObjectId(copyObjectId),
      },
      {
        $set: {
          visibility: 'published',
          publishedAt: now,
          draftSourceCopyId: null,
        },
      },
    );
  }

  async deleteDraftsForCopy(copyObjectId: string): Promise<void> {
    await this.commentModel.deleteMany({
      visibility: 'draft',
      draftSourceCopyId: new Types.ObjectId(copyObjectId),
    });
  }
}
