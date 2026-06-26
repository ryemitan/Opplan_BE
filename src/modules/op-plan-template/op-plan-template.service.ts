import { ConflictException, Injectable } from '@nestjs/common';
import { OpPlanTemplateRepository } from '@modules/op-plan-template/repositories/op-plan-template.repository';
import { GetOpPlanTemplateListDto } from '@modules/op-plan-template/dto/get-op-plan-template-list.dto';
import { CreateOpPlanTemplateDto } from '@modules/op-plan-template/dto/create-op-plan-template.dto';
import { OpPlanTemplateEntity } from '@modules/op-plan-template/entities/op-plan-template.entity';
import { EOpPlanTemplateStatus } from '@modules/op-plan-template/enums/op-plan-template-status.enum';
import { PaginationOutputEntity } from '@common/entities/pagination-output.entity';
import { OpPlanTemplate } from '@common/database/schemas/op-plan-template.schema';
import { User } from '@common/database/models/user.model';
import { OP_PLAN_TEMPLATE_ERROR_VOCABULARY } from '@common/error-vocabularies/op-plan-template.error.vocabulary';

@Injectable()
export class OpPlanTemplateService {
  constructor(
    private readonly opPlanTemplateRepository: OpPlanTemplateRepository,
  ) {}

  findAll(
    dto: GetOpPlanTemplateListDto,
  ): Promise<PaginationOutputEntity<OpPlanTemplateEntity>> {
    return this.opPlanTemplateRepository.findAll(dto);
  }

  async create(
    dto: CreateOpPlanTemplateDto,
    user: User,
  ): Promise<OpPlanTemplateEntity> {
    const nameAlreadyExists = await this.opPlanTemplateRepository.existsByName(
      dto.name,
    );
    if (nameAlreadyExists) {
      throw new ConflictException(
        OP_PLAN_TEMPLATE_ERROR_VOCABULARY.TEMPLATE_NAME_ALREADY_EXISTS,
      );
    }

    const created = await this.opPlanTemplateRepository.create({
      name: dto.name,
      status: EOpPlanTemplateStatus.UNPUBLISHED,
      year: null,
      createdByUser: {
        id: user.id,
        firstName: user.firstName,
        lastName: user.lastName,
      },
    });

    return this.toEntity(created);
  }

  private toEntity(doc: OpPlanTemplate): OpPlanTemplateEntity {
    return {
      id: String(doc._id),
      name: doc.name,
      status: doc.status,
      year: doc.year ?? null,
      updatedAt: doc.updatedAt ?? null,
      changedByUser: doc.changedByUser ?? null,
      createdAt: doc.createdAt ?? null,
      createdByUser: doc.createdByUser ?? null,
    };
  }
}
