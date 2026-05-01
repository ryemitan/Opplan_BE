import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Types } from 'mongoose';
import { TUserBase } from '@common/types/user.types';
import { OPERATION_PLAN_ERROR_VOCABULARY } from '@common/error-vocabularies/operation-plan.error.vocabulary';
import { OperationPlanCommentRepository } from '@modules/operation-plan/repositories/operation-plan-comment.repository';
import { OperationPlanCopyRepository } from '@modules/operation-plan/repositories/operation-plan-copy.repository';
import { CreateOperationPlanCommentDto } from '@modules/operation-plan/dto/create-operation-plan-comment.dto';
import { SerializedEditorState } from '@modules/operation-plan/interfaces/serialized-editor-state.interface';
import { isCommentAnchorNonAnnotatable } from '@modules/operation-plan/const/comment-non-annotatable-patterns.const';
import { OperationPlanCommentResponseEntity } from '@modules/operation-plan/entities/operation-plan-comment.entity';
import { UserService } from '@modules/user/user.service';

type TLeanComment = {
  _id: Types.ObjectId;
  planId: string;
  anchor: { itemUid: string; subField?: string };
  text: SerializedEditorState;
  status: 'active' | 'resolved';
  visibility: 'draft' | 'published';
  publishedAt: Date | null;
  authorId: number;
  resolvedByUserId: number | null;
  resolvedAt: Date | null;
  textEditedAt?: Date | null;
  replies?: Array<{
    _id?: Types.ObjectId;
    authorId: number;
    text: SerializedEditorState;
    createdAt: Date;
    updatedAt: Date;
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
  ) {}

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

    const created = await this.operationPlanCommentRepository.create({
      planId,
      anchor: dto.anchor,
      text: { ...dto.text },
      status: 'active',
      visibility: 'draft',
      publishedAt: null,
      draftSourceCopyId: new Types.ObjectId(dto.editingCopyId),
      authorId: userId,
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
    text: SerializedEditorState;
  }): Promise<void> {
    const now = new Date();
    const res = await this.operationPlanCommentRepository.updateCommentText({
      commentId: params.commentId,
      authorId: params.userId,
      text: { ...params.text },
      editedAt: now,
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
    text: SerializedEditorState;
  }): Promise<void> {
    const now = new Date();
    const res = await this.operationPlanCommentRepository.addReply({
      commentId: params.commentId,
      reply: {
        _id: new Types.ObjectId(),
        authorId: params.userId,
        text: { ...params.text },
        createdAt: now,
        updatedAt: now,
      },
    });
    if (res.matchedCount === 0) {
      throw new BadRequestException(
        OPERATION_PLAN_ERROR_VOCABULARY.OP_PLAN_COMMENT_WRONG_STATE,
      );
    }
  }

  async updateReply(params: {
    commentId: string;
    replyId: string;
    userId: number;
    text: SerializedEditorState;
  }): Promise<void> {
    const now = new Date();
    const res = await this.operationPlanCommentRepository.updateReply({
      commentId: params.commentId,
      replyId: params.replyId,
      authorId: params.userId,
      text: { ...params.text },
      updatedAt: now,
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
    const users = await this.userService.getBaseDataByIds([...userIds]);
    const byId = new Map<number, TUserBase>();
    for (const u of users) {
      byId.set(u.id, {
        id: u.id,
        email: u.email,
        firstName: u.firstName,
        lastName: u.lastName,
      });
    }

    return rows.map((doc) => {
      const author = byId.get(doc.authorId);
      const resolvedBy =
        doc.resolvedByUserId != null ? byId.get(doc.resolvedByUserId) : null;

      const replies =
        (doc.replies ?? [])
          .slice()
          .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime())
          .map((r, replyIndex) => {
            const replyAuthor = byId.get(r.authorId);
            const replyId =
              r._id != null
                ? String(r._id)
                : `${String(doc._id)}-reply-${replyIndex}`;
            return {
              id: replyId,
              text: r.text as SerializedEditorState,
              author: {
                id: r.authorId,
                firstName: replyAuthor?.firstName ?? '',
                lastName: replyAuthor?.lastName ?? '',
              },
              createdAt: r.createdAt.toISOString(),
              updatedAt: r.updatedAt.toISOString(),
            };
          }) ?? [];

      return {
        id: String(doc._id),
        planId: doc.planId,
        anchor: doc.anchor,
        text: doc.text as SerializedEditorState,
        status: doc.status,
        visibility: doc.visibility,
        publishedAt: doc.publishedAt ? doc.publishedAt.toISOString() : null,
        textEditedAt: doc.textEditedAt ? doc.textEditedAt.toISOString() : null,
        author: {
          id: doc.authorId,
          firstName: author?.firstName ?? '',
          lastName: author?.lastName ?? '',
        },
        resolvedBy:
          doc.resolvedByUserId != null
            ? {
                id: doc.resolvedByUserId,
                firstName: resolvedBy?.firstName ?? '',
                lastName: resolvedBy?.lastName ?? '',
              }
            : null,
        resolvedAt: doc.resolvedAt ? doc.resolvedAt.toISOString() : null,
        createdAt: doc.createdAt?.toISOString() ?? new Date(0).toISOString(),
        updatedAt: doc.updatedAt?.toISOString() ?? new Date(0).toISOString(),
        replies,
      };
    });
  }
}
