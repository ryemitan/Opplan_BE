import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { CommentNotificationSentEvent } from '@common/database/schemas/comment-notification-sent-event.schema';

@Injectable()
export class CommentNotificationSentEventRepository {
  constructor(
    @InjectModel(CommentNotificationSentEvent.name)
    private readonly model: Model<CommentNotificationSentEvent>,
  ) {}

  async findExistingEventKeys(
    userId: number,
    planId: string,
    eventKeys: string[],
  ): Promise<Set<string>> {
    if (!eventKeys.length) {
      return new Set();
    }
    const rows = await this.model
      .find({
        userId,
        planId,
        eventKey: { $in: eventKeys },
      })
      .select({ eventKey: 1 })
      .lean()
      .exec();
    return new Set(rows.map((r) => r.eventKey));
  }

  async recordSentBatch(
    userId: number,
    planId: string,
    eventKeys: string[],
  ): Promise<void> {
    if (!eventKeys.length) {
      return;
    }
    const ops = eventKeys.map((eventKey) => ({
      updateOne: {
        filter: { userId, planId, eventKey },
        update: {
          $setOnInsert: { userId, planId, eventKey },
        },
        upsert: true,
      },
    }));
    await this.model.bulkWrite(ops, { ordered: false });
  }
}
