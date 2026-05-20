import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import type { HydratedDocument } from 'mongoose';
import { Model } from 'mongoose';
import {
  CommentNotificationBatch,
  CommentNotificationBatchEventSubdoc,
} from '@common/database/schemas/comment-notification-batch.schema';

export type TCommentBatchEventInput = {
  eventKey: string;
  kind: string;
  commentId: string;
  replyId: string | null;
  actorUserId: number;
};

@Injectable()
export class CommentNotificationBatchRepository {
  constructor(
    @InjectModel(CommentNotificationBatch.name)
    private readonly model: Model<CommentNotificationBatch>,
  ) {}

  /**
   * Merges events by `eventKey`, resets sliding `flushAt`, upserts the batch row.
   */
  async upsertMergeEvents(params: {
    userId: number;
    planId: string;
    flushAt: Date;
    events: TCommentBatchEventInput[];
  }): Promise<void> {
    const doc = await this.model.findOne({
      userId: params.userId,
      planId: params.planId,
    });

    const byKey = new Map<string, TCommentBatchEventInput>();
    if (doc?.events?.length) {
      for (const e of doc.events) {
        byKey.set(e.eventKey, {
          eventKey: e.eventKey,
          kind: e.kind,
          commentId: e.commentId,
          replyId: e.replyId ?? null,
          actorUserId: e.actorUserId,
        });
      }
    }
    for (const e of params.events) {
      byKey.set(e.eventKey, e);
    }

    await this.model.findOneAndUpdate(
      { userId: params.userId, planId: params.planId },
      {
        $set: {
          flushAt: params.flushAt,
          events: [...byKey.values()].map(
            (e): CommentNotificationBatchEventSubdoc => ({
              eventKey: e.eventKey,
              kind: e.kind,
              commentId: e.commentId,
              replyId: e.replyId,
              actorUserId: e.actorUserId,
            }),
          ),
        },
      },
      { upsert: true, new: true },
    );
  }

  async findDueBefore(
    before: Date,
    limit: number,
  ): Promise<HydratedDocument<CommentNotificationBatch>[]> {
    return this.model
      .find({ flushAt: { $lte: before } })
      .sort({ flushAt: 1 })
      .limit(limit)
      .exec();
  }

  async deleteById(id: string): Promise<void> {
    await this.model.deleteOne({ _id: id }).exec();
  }
}
