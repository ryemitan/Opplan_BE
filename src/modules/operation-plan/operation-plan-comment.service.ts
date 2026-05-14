import {
  BadRequestException,
  ForbiddenException,
  forwardRef,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Types } from 'mongoose';
import { OPERATION_PLAN_ERROR_VOCABULARY } from '@common/error-vocabularies/operation-plan.error.vocabulary';
import { OperationPlanCommentRepository } from '@modules/operation-plan/repositories/operation-plan-comment.repository';
import { OperationPlanCopyRepository } from '@modules/operation-plan/repositories/operation-plan-copy.repository';
import { CreateOperationPlanCommentDto } from '@modules/operation-plan/dto/create-operation-plan-comment.dto';
import { SerializedEditorState } from '@modules/operation-plan/interfaces/serialized-editor-state.interface';
import { isCommentAnchorNonAnnotatable } from '@modules/operation-plan/const/comment-non-annotatable-patterns.const';
import { OperationPlanCommentResponseEntity } from '@modules/operation-plan/entities/operation-plan-comment.entity';
import { UserService } from '@modules/user/user.service';
import { OperationPlanService } from '@modules/operation-plan/operation-plan.service';

type TCommentAuthorFields = {
  id: number;
  firstName: string;
  lastName: string;
  isActive: boolean;
};

type TLeanComment = {
  _id: Types.ObjectId;
  planId: string;
  anchor: { itemUid: string; subField?: string };
  text: SerializedEditorState;
  renderedHtml?: string;
  status: 'active' | 'resolved';
  visibility: 'draft' | 'published';
  publishedAt: Date | null;
  authorId: number;
  mentionedUserIds?: number[];
  resolvedByUserId: number | null;
  resolvedAt: Date | null;
  textEditedAt?: Date | null;
  replies?: Array<{
    _id?: Types.ObjectId;
    authorId: number;
    text: SerializedEditorState;
    renderedHtml?: string;
    createdAt: Date;
    updatedAt: Date;
    mentionedUserIds?: number[];
  }>;
  createdAt?: Date;
  updatedAt?: Date;
};

@Injectable()
export class OperationPlanCommentService {
  constructor(
    private readonly operationPlanCommentRepository: OperationPlanCommentRepository,
    private readonly operationPlanCopyRepository: OperationPlanCopyRepository,
    private readonly userService: UserService,
    @Inject(forwardRef(() => OperationPlanService))
    private readonly operationPlanService: OperationPlanService,
  ) {}

  private normalizeMentionedUserIds(ids?: number[]): number[] {
    if (!ids?.length) {
      return [];
    }
    return [...new Set(ids)];
  }

  private async assertMentionedUsersValidForPlan(
    planId: string,
    rawIds?: number[],
  ): Promise<void> {
    const ids = this.normalizeMentionedUserIds(rawIds);
    if (!ids.length) {
      return;
    }

    const mainOp = await this.operationPlanService.getOPById(planId, true);

    await Promise.all(
      ids.map(async (id) => {
        const user =
          await this.userService.findByIdWithRolesForOpPlanAccess(id);
        if (!user) {
          throw new BadRequestException(
            OPERATION_PLAN_ERROR_VOCABULARY.OP_PLAN_COMMENT_INVALID_MENTION_USER_IDS,
          );
        }
        const canView =
          await this.operationPlanService.userHasViewAccessToOperationPlanEntity(
            user,
            mainOp.entityType,
            mainOp.entityId,
          );
        if (!canView) {
          throw new BadRequestException(
            OPERATION_PLAN_ERROR_VOCABULARY.OP_PLAN_COMMENT_INVALID_MENTION_USER_IDS,
          );
        }
      }),
    );
  }

  private toAuthorSnapshot(
    userId: number,
    byId: Map<number, TCommentAuthorFields>,
  ): {
    id: number;
    firstName: string;
    lastName: string;
    isDeactivated: boolean;
  } {
    const u = byId.get(userId);
    return {
      id: userId,
      firstName: u?.firstName ?? '',
      lastName: u?.lastName ?? '',
      isDeactivated: u ? !u.isActive : true,
    };
  }

  async findByPlanForUser(
    planId: string,
    userId: number,
  ): Promise<OperationPlanCommentResponseEntity[]> {
    const rows = (await this.operationPlanCommentRepository.findVisibleForPlan(
      planId,
      userId,
    )) as unknown as TLeanComment[];

    return this.mapCommentsToResponse(rows);
  }

  async hasUnresolvedComments(planId: string): Promise<boolean> {
    const count =
      await this.operationPlanCommentRepository.countUnresolvedPublishedForPlan(
        planId,
      );
    return count > 0;
  }

  async create(
    planId: string,
    dto: CreateOperationPlanCommentDto,
    userId: number,
  ): Promise<OperationPlanCommentResponseEntity> {
    const copy = await this.operationPlanCopyRepository.getOPCopyByIdAndUserId(
      dto.editingCopyId,
      userId,
    );
    if (!copy) {
      throw new BadRequestException(
        OPERATION_PLAN_ERROR_VOCABULARY.OP_PLAN_COMMENT_INVALID_COPY,
      );
    }
    const mainId =
      copy.mainOpPlanId instanceof Types.ObjectId
        ? copy.mainOpPlanId.toString()
        : (copy.mainOpPlanId as { toString(): string }).toString();
    if (mainId !== planId) {
      throw new BadRequestException(
        OPERATION_PLAN_ERROR_VOCABULARY.OP_PLAN_COMMENT_INVALID_COPY,
      );
    }

    if (isCommentAnchorNonAnnotatable(dto.anchor)) {
      throw new BadRequestException(
        OPERATION_PLAN_ERROR_VOCABULARY.OP_PLAN_COMMENT_ANCHOR_NOT_ALLOWED,
      );
    }

    const mentionIds = this.normalizeMentionedUserIds(dto.mentionedUserIds);
    await this.assertMentionedUsersValidForPlan(planId, mentionIds);

    const created = await this.operationPlanCommentRepository.create({
      planId,
      anchor: dto.anchor,
      text: { ...dto.text },
      renderedHtml: dto.renderedHtml,
      status: 'active',
      visibility: 'draft',
      publishedAt: null,
      draftSourceCopyId: new Types.ObjectId(dto.editingCopyId),
      authorId: userId,
      mentionedUserIds: mentionIds,
      resolvedByUserId: null,
      resolvedAt: null,
    });

    const list = await this.mapCommentsToResponse([
      created as unknown as TLeanComment,
    ]);
    const first = list[0];
    if (!first) {
      throw new NotFoundException(
        OPERATION_PLAN_ERROR_VOCABULARY.OPERATION_PLAN_NOT_FOUND,
      );
    }
    return first;
  }

  async promoteDraftsForCopy(
    copyObjectId: string,
    mainPlanId: string,
  ): Promise<void> {
    await this.operationPlanCommentRepository.promoteDraftsForCopy(
      mainPlanId,
      copyObjectId,
    );
  }

  async discardDraftsForCopy(copyObjectId: string): Promise<void> {
    await this.operationPlanCommentRepository.deleteDraftsForCopy(copyObjectId);
  }

  async getCommentById(commentId: string) {
    return this.operationPlanCommentRepository.findById(commentId);
  }

  async updateCommentText(params: {
    commentId: string;
    userId: number;
    planId: string;
    text: SerializedEditorState;
    renderedHtml: string;
    mentionedUserIds?: number[];
  }): Promise<void> {
    let mentionForRepo: number[] | undefined;
    if (params.mentionedUserIds !== undefined) {
      const mentionIds = this.normalizeMentionedUserIds(
        params.mentionedUserIds,
      );
      await this.assertMentionedUsersValidForPlan(params.planId, mentionIds);
      mentionForRepo = mentionIds;
    }

    const now = new Date();
    const res = await this.operationPlanCommentRepository.updateCommentText({
      commentId: params.commentId,
      authorId: params.userId,
      text: { ...params.text },
      renderedHtml: params.renderedHtml,
      editedAt: now,
      mentionedUserIds: mentionForRepo,
    });
    if (res.matchedCount === 0) {
      throw new ForbiddenException(
        OPERATION_PLAN_ERROR_VOCABULARY.OP_PLAN_COMMENT_FORBIDDEN,
      );
    }
  }

  async deleteComment(params: {
    commentId: string;
    userId: number;
  }): Promise<void> {
    const res = await this.operationPlanCommentRepository.hardDeleteComment({
      commentId: params.commentId,
      authorId: params.userId,
    });
    if (res.deletedCount === 0) {
      throw new ForbiddenException(
        OPERATION_PLAN_ERROR_VOCABULARY.OP_PLAN_COMMENT_FORBIDDEN,
      );
    }
  }

  async addReply(params: {
    commentId: string;
    userId: number;
    planId: string;
    text: SerializedEditorState;
    renderedHtml: string;
    mentionedUserIds?: number[];
  }): Promise<string> {
    const mentionIds = this.normalizeMentionedUserIds(params.mentionedUserIds);
    await this.assertMentionedUsersValidForPlan(params.planId, mentionIds);

    const replyObjectId = new Types.ObjectId();
    const now = new Date();
    const res = await this.operationPlanCommentRepository.addReply({
      commentId: params.commentId,
      reply: {
        _id: replyObjectId,
        authorId: params.userId,
        text: { ...params.text },
        renderedHtml: params.renderedHtml,
        createdAt: now,
        updatedAt: now,
        mentionedUserIds: mentionIds,
      },
    });
    if (res.matchedCount === 0) {
      throw new BadRequestException(
        OPERATION_PLAN_ERROR_VOCABULARY.OP_PLAN_COMMENT_WRONG_STATE,
      );
    }
    return String(replyObjectId);
  }

  async updateReply(params: {
    commentId: string;
    replyId: string;
    userId: number;
    planId: string;
    text: SerializedEditorState;
    renderedHtml: string;
    mentionedUserIds?: number[];
  }): Promise<void> {
    let mentionForRepo: number[] | undefined;
    if (params.mentionedUserIds !== undefined) {
      const mentionIds = this.normalizeMentionedUserIds(
        params.mentionedUserIds,
      );
      await this.assertMentionedUsersValidForPlan(params.planId, mentionIds);
      mentionForRepo = mentionIds;
    }

    const now = new Date();
    const res = await this.operationPlanCommentRepository.updateReply({
      commentId: params.commentId,
      replyId: params.replyId,
      authorId: params.userId,
      text: { ...params.text },
      renderedHtml: params.renderedHtml,
      updatedAt: now,
      mentionedUserIds: mentionForRepo,
    });
    if (res.matchedCount === 0) {
      throw new ForbiddenException(
        OPERATION_PLAN_ERROR_VOCABULARY.OP_PLAN_COMMENT_FORBIDDEN,
      );
    }
  }

  async resolveComment(params: {
    commentId: string;
    resolverUserId: number;
    allowNonAuthor: boolean;
  }): Promise<void> {
    const comment = await this.operationPlanCommentRepository.findById(
      params.commentId,
    );
    if (!comment) {
      throw new NotFoundException(
        OPERATION_PLAN_ERROR_VOCABULARY.OP_PLAN_COMMENT_NOT_FOUND,
      );
    }
    if (comment.status !== 'active') {
      throw new BadRequestException(
        OPERATION_PLAN_ERROR_VOCABULARY.OP_PLAN_COMMENT_WRONG_STATE,
      );
    }
    if (!params.allowNonAuthor && comment.authorId !== params.resolverUserId) {
      throw new ForbiddenException(
        OPERATION_PLAN_ERROR_VOCABULARY.OP_PLAN_COMMENT_FORBIDDEN,
      );
    }
    await this.operationPlanCommentRepository.setResolved({
      commentId: params.commentId,
      status: 'resolved',
      resolvedByUserId: params.resolverUserId,
      resolvedAt: new Date(),
    });
  }

  async unresolveComment(params: {
    commentId: string;
    resolverUserId: number;
    allowNonAuthor: boolean;
  }): Promise<void> {
    const comment = await this.operationPlanCommentRepository.findById(
      params.commentId,
    );
    if (!comment) {
      throw new NotFoundException(
        OPERATION_PLAN_ERROR_VOCABULARY.OP_PLAN_COMMENT_NOT_FOUND,
      );
    }
    if (comment.status !== 'resolved') {
      throw new BadRequestException(
        OPERATION_PLAN_ERROR_VOCABULARY.OP_PLAN_COMMENT_WRONG_STATE,
      );
    }
    if (!params.allowNonAuthor && comment.authorId !== params.resolverUserId) {
      throw new ForbiddenException(
        OPERATION_PLAN_ERROR_VOCABULARY.OP_PLAN_COMMENT_FORBIDDEN,
      );
    }
    await this.operationPlanCommentRepository.setUnresolved({
      commentId: params.commentId,
      status: 'active',
    });
  }

  private async mapCommentsToResponse(
    rows: TLeanComment[],
  ): Promise<OperationPlanCommentResponseEntity[]> {
    if (!rows.length) {
      return [];
    }
    const userIds = new Set<number>();
    for (const r of rows) {
      userIds.add(r.authorId);
      if (r.resolvedByUserId != null) {
        userIds.add(r.resolvedByUserId);
      }
      for (const reply of r.replies ?? []) {
        userIds.add(reply.authorId);
      }
    }
    const users = await this.userService.getCommentAuthorFieldsByIds([
      ...userIds,
    ]);
    const byId = new Map<number, TCommentAuthorFields>();
    for (const u of users) {
      byId.set(u.id, u);
    }

    return rows.map((doc) => {
      const replies =
        (doc.replies ?? [])
          .slice()
          .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime())
          .map((r, replyIndex) => {
            const replyId =
              r._id != null
                ? String(r._id)
                : `${String(doc._id)}-reply-${replyIndex}`;
            return {
              id: replyId,
              text: r.text as SerializedEditorState,
              renderedHtml: r.renderedHtml ?? '',
              author: this.toAuthorSnapshot(r.authorId, byId),
              createdAt: r.createdAt.toISOString(),
              updatedAt: r.updatedAt.toISOString(),
              mentionedUserIds: r.mentionedUserIds ?? [],
            };
          }) ?? [];

      return {
        id: String(doc._id),
        planId: doc.planId,
        anchor: doc.anchor,
        text: doc.text as SerializedEditorState,
        renderedHtml: doc.renderedHtml ?? '',
        status: doc.status,
        visibility: doc.visibility,
        publishedAt: doc.publishedAt ? doc.publishedAt.toISOString() : null,
        textEditedAt: doc.textEditedAt ? doc.textEditedAt.toISOString() : null,
        author: this.toAuthorSnapshot(doc.authorId, byId),
        resolvedBy:
          doc.resolvedByUserId != null
            ? this.toAuthorSnapshot(doc.resolvedByUserId, byId)
            : null,
        resolvedAt: doc.resolvedAt ? doc.resolvedAt.toISOString() : null,
        createdAt: doc.createdAt?.toISOString() ?? new Date(0).toISOString(),
        updatedAt: doc.updatedAt?.toISOString() ?? new Date(0).toISOString(),
        replies,
        mentionedUserIds: doc.mentionedUserIds ?? [],
      };
    });
  }
}
