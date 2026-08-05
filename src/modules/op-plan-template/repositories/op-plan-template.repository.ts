import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, PipelineStage, Types } from 'mongoose';
import { OpPlanTemplate } from '@common/database/schemas/op-plan-template.schema';
import { EOpPlanTemplateStatus } from '@modules/op-plan-template/enums/op-plan-template-status.enum';
import { GetOpPlanTemplateListDto } from '@modules/op-plan-template/dto/get-op-plan-template-list.dto';
import { OpPlanTemplateEntity } from '@modules/op-plan-template/entities/op-plan-template.entity';
import { PaginationOutputEntity } from '@common/entities/pagination-output.entity';
import { CreatedByUser } from '@common/database/schemas/created-by-user.schema';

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

    // Case-insensitive name search. The term is regex-escaped so special
    // characters match literally (DocumentDB has no collation support)
    const matchStage: PipelineStage[] = dto.search
      ? [
          {
            $match: {
              name: {
                $regex: dto.search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'),
                $options: 'i',
              },
            },
          },
        ]
      : [];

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
      ...matchStage,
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

    const countPipeline: PipelineStage[] = [...matchStage, { $count: 'total' }];

    const [rawRows, countResult] = await Promise.all([
      this.opPlanTemplateModel.aggregate(dataPipeline),
      this.opPlanTemplateModel.aggregate(countPipeline),
    ]);

    const rows: OpPlanTemplateEntity[] = rawRows.map((doc) => ({
      id: (doc._id as Types.ObjectId).toString(),
      name: doc.name,
      status: doc.status,
      year: doc.year ?? null,
      isDefault: doc.isDefault ?? false,
      updatedAt: doc.updatedAt ?? null,
      changedByUser: doc.changedByUser ?? null,
      createdAt: doc.createdAt ?? null,
      createdByUser: doc.createdByUser ?? null,
      // Editing lock lives in Redis; the service enriches rows after this query.
      editingUser: null,
      opPlanTitleFormat: doc.opPlanTitleFormat ?? null,
      // OP-plan count lives in the operation-plan module; the service enriches
      // rows after this query (AOP-6678).
      hasCreatedOpPlans: false,
    }));

    return {
      rows,
      count: countResult[0]?.total ?? 0,
    };
  }

  async findById(id: string): Promise<OpPlanTemplate | null> {
    return this.opPlanTemplateModel.findById(id).exec();
  }

  async create(data: Partial<OpPlanTemplate>): Promise<OpPlanTemplate> {
    return this.opPlanTemplateModel.create(data);
  }

  async updateById(
    id: string,
    data: Partial<{
      name: string;
      status: EOpPlanTemplateStatus;
      year: number | null;
      isDefault: boolean;
      changedByUser: CreatedByUser | null;
      sections: Record<string, unknown>[];
      opPlanTitleFormat: Record<string, unknown>[] | null;
    }>,
  ): Promise<OpPlanTemplate | null> {
    return this.opPlanTemplateModel
      .findByIdAndUpdate(id, { $set: data }, { new: true })
      .exec();
  }

  /** The template with an exact-match name, or `null`. Used by the default-template migration to locate the seeded Standard Template for backfill. */
  async findByName(name: string): Promise<OpPlanTemplate | null> {
    return this.opPlanTemplateModel.findOne({ name }).exec();
  }

  /**
   * Case-insensitive uniqueness check on the template name, e.g. "My Template"
   * collides with "my template". Uses an anchored regex (DocumentDB has no
   * collation support on `countDocuments`); the name is regex-escaped so
   * special characters are matched literally.
   */
  async existsByName(name: string): Promise<boolean> {
    const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const count = await this.opPlanTemplateModel.countDocuments({
      name: { $regex: `^${escaped}$`, $options: 'i' },
    });
    return count > 0;
  }

  async deleteById(id: string): Promise<void> {
    await this.opPlanTemplateModel.findByIdAndDelete(id).exec();
  }

  async existsByNameExcludingId(
    name: string,
    excludeId: string,
  ): Promise<boolean> {
    const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const count = await this.opPlanTemplateModel.countDocuments({
      name: { $regex: `^${escaped}$`, $options: 'i' },
      _id: { $ne: new Types.ObjectId(excludeId) },
    });
    return count > 0;
  }

  /**
   * True if another Published template already claims `year`. Each planning
   * year may have at most one published template (AOP-567). `excludeId` skips
   * the template being published (defensive; publish only runs on Unpublished).
   */
  async existsPublishedByYear(
    year: number,
    excludeId?: string,
  ): Promise<boolean> {
    const filter: Record<string, unknown> = {
      status: EOpPlanTemplateStatus.PUBLISHED,
      year,
    };
    if (excludeId) {
      filter._id = { $ne: new Types.ObjectId(excludeId) };
    }
    const count = await this.opPlanTemplateModel.countDocuments(filter);
    return count > 0;
  }

  /** The distinct years that already have a Published template. */
  async findPublishedYears(): Promise<number[]> {
    const years = await this.opPlanTemplateModel
      .distinct('year', {
        status: EOpPlanTemplateStatus.PUBLISHED,
        year: { $ne: null },
      })
      .exec();
    return years as number[];
  }

  /**
   * The single Published template for a planning year, or `null` if none exists.
   * The publish flow enforces at most one Published template per year, so this
   * is a single-or-none lookup — the source of truth for template-driven OP
   * creation.
   */
  async findPublishedByYear(year: number): Promise<OpPlanTemplate | null> {
    return this.opPlanTemplateModel
      .findOne({ status: EOpPlanTemplateStatus.PUBLISHED, year })
      .exec();
  }
}
