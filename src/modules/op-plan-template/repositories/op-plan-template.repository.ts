import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, PipelineStage, Types } from 'mongoose';
import { OpPlanTemplate } from '@common/database/schemas/op-plan-template.schema';
import { EOpPlanTemplateStatus } from '@modules/op-plan-template/enums/op-plan-template-status.enum';
import { GetOpPlanTemplateListDto } from '@modules/op-plan-template/dto/get-op-plan-template-list.dto';
import { OpPlanTemplateEntity } from '@modules/op-plan-template/entities/op-plan-template.entity';
import { PaginationOutputEntity } from '@common/entities/pagination-output.entity';

@Injectable()
export class OpPlanTemplateRepository {
  constructor(
    @InjectModel(OpPlanTemplate.name)
    private readonly opPlanTemplateModel: Model<OpPlanTemplate>,
  ) {}

  async findAll(
    dto: GetOpPlanTemplateListDto,
  ): Promise<PaginationOutputEntity<OpPlanTemplateEntity>> {
    const page = dto.page ?? 1;
    const limit = dto.limit ?? 10;
    const skip = (page - 1) * limit;

    const sortStage: PipelineStage = {
      $sort: {
        // Published (0) before Unpublished (1)
        _sortGroup: 1,
        // Published: newest year first; Unpublished: null sorts consistently, then by updatedAt
        year: -1,
        updatedAt: -1,
      },
    };

    const dataPipeline: PipelineStage[] = [
      {
        $addFields: {
          _sortGroup: {
            $cond: [
              { $eq: ['$status', EOpPlanTemplateStatus.PUBLISHED] },
              0,
              1,
            ],
          },
        },
      },
      sortStage,
      { $skip: skip },
      { $limit: limit },
      {
        $project: {
          _sortGroup: 0,
        },
      },
    ];

    const countPipeline: PipelineStage[] = [{ $count: 'total' }];

    const [rawRows, countResult] = await Promise.all([
      this.opPlanTemplateModel.aggregate(dataPipeline),
      this.opPlanTemplateModel.aggregate(countPipeline),
    ]);

    const rows: OpPlanTemplateEntity[] = rawRows.map((doc) => ({
      id: (doc._id as Types.ObjectId).toString(),
      name: doc.name,
      status: doc.status,
      year: doc.year ?? null,
      updatedAt: doc.updatedAt ?? null,
      changedByUser: doc.changedByUser ?? null,
      createdAt: doc.createdAt ?? null,
      createdByUser: doc.createdByUser ?? null,
    }));

    return {
      rows,
      count: countResult[0]?.total ?? 0,
    };
  }

  async create(data: {
    name: string;
    status: EOpPlanTemplateStatus;
    year?: number | null;
    createdByUser?: { id: number; firstName: string; lastName: string } | null;
  }): Promise<OpPlanTemplate> {
    return this.opPlanTemplateModel.create(data);
  }

  async exists(filter: Partial<{ name: string }>): Promise<boolean> {
    const count = await this.opPlanTemplateModel.countDocuments(filter);
    return count > 0;
  }
}
