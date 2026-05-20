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
    return (
      this.commentModel
        .find({
          planId,
          $or: [
            { visibility: 'published' },
            { visibility: 'draft', authorId: userId },
          ],
        })
        // AC: unresolved first, then resolved; newest first within group
        .sort({ status: 1, createdAt: -1 })
        .lean()
        .exec()
    );
  }

  async findById(commentId: string) {
    return this.commentModel.findById(commentId).exec();
  }

  async countUnresolvedPublishedForPlan(planId: string): Promise<number> {
    return this.commentModel
      .countDocuments({ planId, visibility: 'published', status: 'active' })
      .exec();
  }

  async updateCommentText(params: {
    commentId: string;
    authorId: number;
    text: Record<string, unknown>;
    renderedHtml: string;
    editedAt: Date;
    mentionedUserIds?: number[];
  }) {
    const $set: Record<string, unknown> = {
      text: params.text,
      renderedHtml: params.renderedHtml,
      textEditedAt: params.editedAt,
    };
    if (params.mentionedUserIds !== undefined) {
      $set.mentionedUserIds = params.mentionedUserIds;
    }
    return this.commentModel.updateOne(
      {
        _id: new Types.ObjectId(params.commentId),
        authorId: params.authorId,
        status: 'active',
        'replies.0': { $exists: false },
      },
      { $set },
    );
  }

  async hardDeleteComment(params: { commentId: string; authorId: number }) {
    return this.commentModel.deleteOne({
      _id: new Types.ObjectId(params.commentId),
      authorId: params.authorId,
      'replies.0': { $exists: false },
    });
  }

  async setResolved(params: {
    commentId: string;
    status: 'resolved';
    resolvedByUserId: number;
    resolvedAt: Date;
  }) {
    return this.commentModel.updateOne(
      { _id: new Types.ObjectId(params.commentId) },
      {
        $set: {
          status: params.status,
          resolvedByUserId: params.resolvedByUserId,
          resolvedAt: params.resolvedAt,
        },
      },
    );
  }

  async setUnresolved(params: { commentId: string; status: 'active' }) {
    return this.commentModel.updateOne(
      { _id: new Types.ObjectId(params.commentId) },
      {
        $set: {
          status: params.status,
          resolvedByUserId: null,
          resolvedAt: null,
        },
      },
    );
  }

  async addReply(params: {
    commentId: string;
    reply: {
      _id: Types.ObjectId;
      authorId: number;
      text: Record<string, unknown>;
      renderedHtml: string;
      createdAt: Date;
      updatedAt: Date;
      mentionedUserIds: number[];
    };
  }) {
    return this.commentModel.updateOne(
      {
        _id: new Types.ObjectId(params.commentId),
        visibility: 'published',
        status: 'active',
      },
      { $push: { replies: params.reply } },
    );
  }

  async updateReply(params: {
    commentId: string;
    replyId: string;
    authorId: number;
    text: Record<string, unknown>;
    renderedHtml: string;
    updatedAt: Date;
    mentionedUserIds?: number[];
  }) {
    const $set: Record<string, unknown> = {
      'replies.$[r].text': params.text,
      'replies.$[r].renderedHtml': params.renderedHtml,
      'replies.$[r].updatedAt': params.updatedAt,
    };
    if (params.mentionedUserIds !== undefined) {
      $set['replies.$[r].mentionedUserIds'] = params.mentionedUserIds;
    }
    return this.commentModel.updateOne(
      {
        _id: new Types.ObjectId(params.commentId),
        visibility: 'published',
        status: 'active',
      },
      { $set },
      {
        arrayFilters: [
          {
            'r._id': new Types.ObjectId(params.replyId),
            'r.authorId': params.authorId,
          },
        ],
      },
    );
  }

  async findDraftCommentsForCopy(mainPlanId: string, copyObjectId: string) {
    return this.commentModel
      .find({
        planId: mainPlanId,
        visibility: 'draft',
        draftSourceCopyId: new Types.ObjectId(copyObjectId),
      })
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
