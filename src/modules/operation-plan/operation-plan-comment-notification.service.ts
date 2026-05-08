import { forwardRef, Inject, Injectable, Logger } from '@nestjs/common';
import { EmailService } from '@common/email/services/email/email.service';
import { EmailTemplateType } from '@common/email/enums/email-template-type.enum';
import type { ICommentDirectInteractionGroupedEmailPayload } from '@common/email/types/email-payload.type';
import { AppConfigService } from '@modules/app-config/app-config.service';
import { UserService } from '@modules/user/user.service';
import { OperationPlanService } from '@modules/operation-plan/operation-plan.service';
import { OperationPlanCommentRepository } from '@modules/operation-plan/repositories/operation-plan-comment.repository';
import { CommentNotificationBatchRepository } from '@modules/operation-plan/repositories/comment-notification-batch.repository';
import { CommentNotificationSentEventRepository } from '@modules/operation-plan/repositories/comment-notification-sent-event.repository';
import {
  COMMENT_NOTIFICATION_DEBOUNCE_MS,
  ECommentNotificationEventKind,
} from '@modules/operation-plan/const/comment-notification.constants';
import { formatCommentNotificationTimestamp } from '@modules/operation-plan/helpers/comment-notification-time.helper';
import {
  buildCommentDiscussionUrl,
  buildOperationalPlanReviewUrl,
  type TOperationalPlanReviewQueryContext,
} from '@modules/operation-plan/helpers/comment-notification-url.helper';
import {
  hasRecipientRepliedAfter,
  resolveActivityInstant,
  resolveRootMentionDisplayInstant,
} from '@modules/operation-plan/helpers/comment-notification-engagement.helper';
import {
  shouldEnqueueReplyToYoursForReply,
  threadActivityRecipientIdsForReply,
} from '@modules/operation-plan/helpers/reply-comment-notification-dedupe.helper';
import { buildCommentEmailSnippetHtml } from '@modules/operation-plan/helpers/comment-email-snippet-html.helper';
import type { TCommentBatchEventInput } from '@modules/operation-plan/repositories/comment-notification-batch.repository';
import { OperationPlanComment } from '@common/database/schemas/operation-plan-comment.schema';
import { CommentNotificationBatch } from '@common/database/schemas/comment-notification-batch.schema';
import { EOperationPlanEntityType } from '@common/enums/operation-plan.enum';
import type { HydratedDocument, Types } from 'mongoose';

const FLUSH_BATCH_LIMIT = 50;

@Injectable()
export class OperationPlanCommentNotificationService {
  private readonly logger = new Logger(
    OperationPlanCommentNotificationService.name,
  );

  constructor(
    private readonly appConfig: AppConfigService,
    private readonly emailService: EmailService,
    private readonly userService: UserService,
    private readonly commentRepo: OperationPlanCommentRepository,
    private readonly batchRepo: CommentNotificationBatchRepository,
    private readonly sentEventRepo: CommentNotificationSentEventRepository,
    @Inject(forwardRef(() => OperationPlanService))
    private readonly operationPlanService: OperationPlanService,
  ) {}

  /**
   * After copy publish: notify mentions on first-time published root comments.
   */
  async handleCommentsFirstPublished(
    planId: string,
    draftDocs: Record<string, unknown>[],
  ): Promise<void> {
    for (const raw of draftDocs) {
      const id = raw._id != null ? String(raw._id) : null;
      const authorId = raw.authorId as number;
      const mentioned = (raw.mentionedUserIds as number[]) ?? [];
      if (!id || authorId == null) {
        continue;
      }
      for (const uid of mentioned) {
        if (uid === authorId) {
          continue;
        }
        await this.enqueueUserEvents(uid, planId, [
          {
            eventKey: `mention:${id}:root:u:${uid}`,
            kind: ECommentNotificationEventKind.MENTION,
            commentId: id,
            replyId: null,
            actorUserId: authorId,
          },
        ]);
      }
    }
  }

  /** New reply on a published thread (repository enforces published parent). */
  async handleReplyCreated(params: {
    planId: string;
    commentId: string;
    replyId: string;
    actorUserId: number;
  }): Promise<void> {
    const { planId, commentId, replyId, actorUserId } = params;
    const comment = await this.commentRepo.findById(commentId);
    if (!comment || comment.visibility !== 'published') {
      return;
    }

    const reply = comment.replies?.find(
      (r) => r._id != null && String(r._id) === replyId,
    );
    if (!reply) {
      return;
    }

    const mentionedIds = reply.mentionedUserIds ?? [];
    for (const uid of mentionedIds) {
      if (uid === actorUserId) {
        continue;
      }
      await this.enqueueUserEvents(uid, planId, [
        {
          eventKey: `mention:r:${commentId}:${replyId}:u:${uid}`,
          kind: ECommentNotificationEventKind.MENTION,
          commentId,
          replyId,
          actorUserId,
        },
      ]);
    }

    const parentAuthorId = comment.authorId;
    if (
      shouldEnqueueReplyToYoursForReply({
        parentAuthorId,
        actorUserId,
        mentionedUserIds: mentionedIds,
      })
    ) {
      await this.enqueueUserEvents(parentAuthorId, planId, [
        {
          eventKey: `reply:${commentId}:${replyId}`,
          kind: ECommentNotificationEventKind.REPLY_TO_YOUR_COMMENT,
          commentId,
          replyId,
          actorUserId,
        },
      ]);
    }

    const participantIds = new Set<number>();
    participantIds.add(comment.authorId);
    for (const r of comment.replies ?? []) {
      participantIds.add(r.authorId);
    }
    const threadRecipients = threadActivityRecipientIdsForReply({
      participantIds,
      actorUserId,
      parentAuthorId,
      mentionedUserIds: mentionedIds,
    });
    for (const uid of threadRecipients) {
      await this.enqueueUserEvents(uid, planId, [
        {
          eventKey: `thread:${commentId}:${replyId}:u:${uid}`,
          kind: ECommentNotificationEventKind.THREAD_ACTIVITY,
          commentId,
          replyId,
          actorUserId,
        },
      ]);
    }
  }

  async handleCommentOrReplyMentionsAfterUpdate(params: {
    planId: string;
    commentId: string;
    replyId: string | null;
    mentionedUserIds: number[];
    actorUserId: number;
  }): Promise<void> {
    const { planId, commentId, replyId, mentionedUserIds, actorUserId } =
      params;
    for (const uid of mentionedUserIds ?? []) {
      if (uid === actorUserId) {
        continue;
      }
      const eventKey = replyId
        ? `mention:r:${commentId}:${replyId}:u:${uid}`
        : `mention:${commentId}:root:u:${uid}`;
      await this.enqueueUserEvents(uid, planId, [
        {
          eventKey,
          kind: ECommentNotificationEventKind.MENTION,
          commentId,
          replyId,
          actorUserId,
        },
      ]);
    }
  }

  async handleResolved(params: {
    planId: string;
    commentId: string;
    resolverUserId: number;
  }): Promise<void> {
    const comment = await this.commentRepo.findById(params.commentId);
    if (!comment || comment.visibility !== 'published') {
      return;
    }

    const participantIds = new Set<number>();
    participantIds.add(comment.authorId);
    for (const r of comment.replies ?? []) {
      participantIds.add(r.authorId);
    }
    for (const uid of participantIds) {
      if (uid === params.resolverUserId) {
        continue;
      }
      await this.enqueueUserEvents(uid, params.planId, [
        {
          eventKey: `resolved:${params.commentId}`,
          kind: ECommentNotificationEventKind.COMMENT_RESOLVED,
          commentId: params.commentId,
          replyId: null,
          actorUserId: params.resolverUserId,
        },
      ]);
    }
  }

  async handleReopened(params: {
    planId: string;
    commentId: string;
    actorUserId: number;
  }): Promise<void> {
    const comment = await this.commentRepo.findById(params.commentId);
    if (!comment || comment.visibility !== 'published') {
      return;
    }

    const participantIds = new Set<number>();
    participantIds.add(comment.authorId);
    for (const r of comment.replies ?? []) {
      participantIds.add(r.authorId);
    }
    for (const uid of participantIds) {
      if (uid === params.actorUserId) {
        continue;
      }
      await this.enqueueUserEvents(uid, params.planId, [
        {
          eventKey: `reopened:${params.commentId}`,
          kind: ECommentNotificationEventKind.COMMENT_REOPENED,
          commentId: params.commentId,
          replyId: null,
          actorUserId: params.actorUserId,
        },
      ]);
    }
  }

  async flushDueBatches(): Promise<void> {
    const due = await this.batchRepo.findDueBefore(
      new Date(),
      FLUSH_BATCH_LIMIT,
    );
    for (const batch of due) {
      try {
        await this.flushOneBatch(batch);
      } catch (err) {
        this.logger.error('COMMENT_NOTIFICATION_FLUSH_FAILED', {
          batchId: String(batch._id),
          error: err instanceof Error ? err.message : String(err),
        });
      }
    }
  }

  private async flushOneBatch(
    batch: HydratedDocument<CommentNotificationBatch> & {
      _id: Types.ObjectId;
    },
  ): Promise<void> {
    const user = await this.userService.findByIdWithRolesForOpPlanAccess(
      batch.userId,
    );
    if (!user?.email) {
      await this.batchRepo.deleteById(String(batch._id));
      return;
    }

    let mainOp: Awaited<ReturnType<OperationPlanService['getOPById']>>;
    try {
      mainOp = await this.operationPlanService.getOPById(batch.planId, true);
    } catch {
      await this.batchRepo.deleteById(String(batch._id));
      return;
    }

    const canView =
      await this.operationPlanService.userHasViewAccessToOperationPlanEntity(
        user,
        mainOp.entityType as EOperationPlanEntityType,
        mainOp.entityId,
      );
    if (!canView) {
      await this.batchRepo.deleteById(String(batch._id));
      return;
    }

    const clientUrl = this.appConfig.clientUrl;
    const planTitle = mainOp.title;
    const reviewQuery: TOperationalPlanReviewQueryContext = {
      entityType: mainOp.entityType as string,
      isCopy: false,
    };
    const operationalPlanUrl = buildOperationalPlanReviewUrl(
      clientUrl,
      batch.planId,
      reviewQuery,
    );

    const eventKeys = batch.events.map((e) => e.eventKey);
    const alreadySent = await this.sentEventRepo.findExistingEventKeys(
      batch.userId,
      batch.planId,
      eventKeys,
    );

    const mentions: ICommentDirectInteractionGroupedEmailPayload['data']['mentions'] =
      [];
    const repliesToYours: ICommentDirectInteractionGroupedEmailPayload['data']['replies_to_yours'] =
      [];
    const threadActivity: ICommentDirectInteractionGroupedEmailPayload['data']['thread_activity'] =
      [];
    const resolved: ICommentDirectInteractionGroupedEmailPayload['data']['resolved'] =
      [];
    const reopened: ICommentDirectInteractionGroupedEmailPayload['data']['reopened'] =
      [];
    const sentKeys: string[] = [];

    for (const ev of batch.events) {
      if (alreadySent.has(ev.eventKey)) {
        continue;
      }

      const comment = await this.commentRepo.findById(ev.commentId);
      if (!comment) {
        continue;
      }
      if (comment.visibility !== 'published') {
        continue;
      }

      const discussionUrl = buildCommentDiscussionUrl(
        clientUrl,
        batch.planId,
        ev.commentId,
        ev.replyId,
        reviewQuery,
      );

      if (
        ev.kind === ECommentNotificationEventKind.MENTION ||
        ev.kind === ECommentNotificationEventKind.REPLY_TO_YOUR_COMMENT ||
        ev.kind === ECommentNotificationEventKind.THREAD_ACTIVITY
      ) {
        const activityAt = resolveActivityInstant(comment, ev);
        if (
          activityAt !== null &&
          hasRecipientRepliedAfter(comment, batch.userId, activityAt)
        ) {
          continue;
        }
      }

      switch (ev.kind) {
        case ECommentNotificationEventKind.MENTION: {
          const { authorName, snippet, atIso } =
            await this.getMentionPresentation(comment, ev.replyId);
          if (!snippet) {
            break;
          }
          mentions.push({
            author_name: authorName,
            time_label: formatCommentNotificationTimestamp(atIso),
            snippet,
            open_discussion_url: discussionUrl,
          });
          sentKeys.push(ev.eventKey);
          break;
        }
        case ECommentNotificationEventKind.REPLY_TO_YOUR_COMMENT: {
          const row = await this.buildReplyToYoursRow(
            comment,
            ev.replyId,
            discussionUrl,
          );
          if (row) {
            repliesToYours.push(row);
            sentKeys.push(ev.eventKey);
          }
          break;
        }
        case ECommentNotificationEventKind.THREAD_ACTIVITY: {
          const row = await this.buildThreadRow(
            comment,
            ev.replyId,
            discussionUrl,
          );
          if (row) {
            threadActivity.push(row);
            sentKeys.push(ev.eventKey);
          }
          break;
        }
        case ECommentNotificationEventKind.COMMENT_RESOLVED: {
          if (comment.status !== 'resolved') {
            break;
          }
          const row = await this.buildResolvedRow(comment, discussionUrl);
          if (row) {
            resolved.push(row);
            sentKeys.push(ev.eventKey);
          }
          break;
        }
        case ECommentNotificationEventKind.COMMENT_REOPENED: {
          if (comment.status !== 'active') {
            break;
          }
          const row = await this.buildReopenedRow(
            comment,
            discussionUrl,
            ev.actorUserId,
          );
          if (row) {
            reopened.push(row);
            sentKeys.push(ev.eventKey);
          }
          break;
        }
        default:
          break;
      }
    }

    const hasAny =
      mentions.length +
      repliesToYours.length +
      threadActivity.length +
      resolved.length +
      reopened.length;

    if (hasAny === 0) {
      await this.batchRepo.deleteById(String(batch._id));
      return;
    }

    const data: ICommentDirectInteractionGroupedEmailPayload['data'] = {
      email_subject: `Comment activity in ${planTitle}`,
      heading_title: `You have new comment activity in ${planTitle}`,
      operational_plan_name: planTitle,
      operational_plan_url: operationalPlanUrl,
      has_mentions: mentions.length > 0,
      mentions,
      has_replies_to_yours: repliesToYours.length > 0,
      replies_to_yours: repliesToYours,
      has_thread_activity: threadActivity.length > 0,
      thread_activity: threadActivity,
      has_resolved: resolved.length > 0,
      resolved,
      has_reopened: reopened.length > 0,
      reopened,
    };

    const payload: ICommentDirectInteractionGroupedEmailPayload = {
      type: EmailTemplateType.COMMENT_DIRECT_INTERACTION_GROUPED,
      data,
    };

    await this.emailService.sendEmail([user.email], payload);

    await this.sentEventRepo.recordSentBatch(
      batch.userId,
      batch.planId,
      sentKeys,
    );
    await this.batchRepo.deleteById(String(batch._id));
  }

  private async buildReplyToYoursRow(
    comment: InstanceType<typeof OperationPlanComment>,
    replyId: string | null,
    discussionUrl: string,
  ) {
    if (!replyId) {
      return null;
    }
    const reply = comment.replies?.find(
      (r) => r._id != null && String(r._id) === replyId,
    );
    if (!reply) {
      return null;
    }
    const [parentName, replyName] = await this.getUserDisplayNames([
      comment.authorId,
      reply.authorId,
    ]);
    const parentSnippet = buildCommentEmailSnippetHtml(
      comment.renderedHtml,
      comment.text as Record<string, unknown>,
    );
    const replySnippet = buildCommentEmailSnippetHtml(
      reply.renderedHtml,
      reply.text as Record<string, unknown>,
    );
    return {
      your_author_name: parentName,
      your_time_label: formatCommentNotificationTimestamp(
        comment.updatedAt ?? comment.createdAt ?? new Date(),
      ),
      your_snippet: parentSnippet,
      reply_author_name: replyName,
      reply_time_label: formatCommentNotificationTimestamp(reply.createdAt),
      reply_snippet: replySnippet,
      open_discussion_url: discussionUrl,
    };
  }

  private async buildThreadRow(
    comment: InstanceType<typeof OperationPlanComment>,
    replyId: string | null,
    discussionUrl: string,
  ) {
    if (!replyId) {
      return null;
    }
    const reply = comment.replies?.find(
      (r) => r._id != null && String(r._id) === replyId,
    );
    if (!reply) {
      return null;
    }
    const [parentName, replyName] = await this.getUserDisplayNames([
      comment.authorId,
      reply.authorId,
    ]);
    return {
      parent_author_name: parentName,
      parent_time_label: formatCommentNotificationTimestamp(
        comment.updatedAt ?? comment.createdAt ?? new Date(),
      ),
      parent_snippet: buildCommentEmailSnippetHtml(
        comment.renderedHtml,
        comment.text as Record<string, unknown>,
      ),
      reply_author_name: replyName,
      reply_time_label: formatCommentNotificationTimestamp(reply.createdAt),
      reply_snippet: buildCommentEmailSnippetHtml(
        reply.renderedHtml,
        reply.text as Record<string, unknown>,
      ),
      open_discussion_url: discussionUrl,
    };
  }

  private async buildResolvedRow(
    comment: InstanceType<typeof OperationPlanComment>,
    discussionUrl: string,
  ) {
    const resolverId = comment.resolvedByUserId;
    if (resolverId == null) {
      return null;
    }
    const [resolverName] = await this.getUserDisplayNames([resolverId]);
    return {
      resolver_name: resolverName,
      time_label: formatCommentNotificationTimestamp(
        comment.resolvedAt ?? new Date(),
      ),
      snippet: buildCommentEmailSnippetHtml(
        comment.renderedHtml,
        comment.text as Record<string, unknown>,
      ),
      open_discussion_url: discussionUrl,
    };
  }

  private async buildReopenedRow(
    comment: InstanceType<typeof OperationPlanComment>,
    discussionUrl: string,
    actorUserId: number,
  ) {
    const [actorName] = await this.getUserDisplayNames([actorUserId]);
    return {
      actor_name: actorName,
      time_label: formatCommentNotificationTimestamp(new Date()),
      snippet: buildCommentEmailSnippetHtml(
        comment.renderedHtml,
        comment.text as Record<string, unknown>,
      ),
      open_discussion_url: discussionUrl,
    };
  }

  private async getMentionPresentation(
    comment: InstanceType<typeof OperationPlanComment>,
    replyId: string | null,
  ): Promise<{ authorName: string; snippet: string; atIso: Date | string }> {
    if (!replyId) {
      const authorName = (
        await this.getUserDisplayNames([comment.authorId])
      )[0];
      const snippet = buildCommentEmailSnippetHtml(
        comment.renderedHtml,
        comment.text as Record<string, unknown>,
      );
      return {
        authorName,
        snippet,
        atIso: resolveRootMentionDisplayInstant(comment),
      };
    }
    const reply = comment.replies?.find(
      (r) => r._id != null && String(r._id) === replyId,
    );
    if (!reply) {
      return { authorName: '', snippet: '', atIso: new Date() };
    }
    const authorName = (await this.getUserDisplayNames([reply.authorId]))[0];
    return {
      authorName,
      snippet: buildCommentEmailSnippetHtml(
        reply.renderedHtml,
        reply.text as Record<string, unknown>,
      ),
      atIso: reply.createdAt,
    };
  }

  private async getUserDisplayNames(ids: number[]): Promise<string[]> {
    const uniq = [...new Set(ids)].filter((x) => x > 0);
    if (!uniq.length) {
      return [];
    }
    const users = await this.userService.getCommentAuthorFieldsByIds(uniq);
    const byId = new Map(users.map((u) => [u.id, u] as const));
    return ids.map((id) => {
      const u = byId.get(id);
      const name = `${u?.firstName ?? ''} ${u?.lastName ?? ''}`.trim();
      return name.length ? name : 'User';
    });
  }

  private async enqueueUserEvents(
    userId: number,
    planId: string,
    events: TCommentBatchEventInput[],
  ): Promise<void> {
    if (userId <= 0 || !events.length) {
      return;
    }

    const filtered: TCommentBatchEventInput[] = [];
    for (const e of events) {
      if (e.actorUserId === userId) {
        continue;
      }
      filtered.push(e);
    }
    if (!filtered.length) {
      return;
    }

    const keys = filtered.map((e) => e.eventKey);
    const already = await this.sentEventRepo.findExistingEventKeys(
      userId,
      planId,
      keys,
    );
    const fresh = filtered.filter((e) => !already.has(e.eventKey));
    if (!fresh.length) {
      return;
    }

    const flushAt = new Date(Date.now() + COMMENT_NOTIFICATION_DEBOUNCE_MS);
    await this.batchRepo.upsertMergeEvents({
      userId,
      planId,
      flushAt,
      events: fresh,
    });
  }
}
