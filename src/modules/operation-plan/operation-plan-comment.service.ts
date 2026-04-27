import {
  BadRequestException,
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
import { collectItemUidsFromSections } from '@modules/operation-plan/helpers/collect-section-uids.util';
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

    const uidSet = collectItemUidsFromSections(copy.sections);
    if (!uidSet.has(dto.anchor.itemUid)) {
      throw new BadRequestException(
        OPERATION_PLAN_ERROR_VOCABULARY.OP_PLAN_COMMENT_ANCHOR_NOT_FOUND,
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

      return {
        id: String(doc._id),
        planId: doc.planId,
        anchor: doc.anchor,
        text: doc.text as SerializedEditorState,
        status: doc.status,
        visibility: doc.visibility,
        publishedAt: doc.publishedAt ? doc.publishedAt.toISOString() : null,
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
        replies: [],
      };
    });
  }
}
