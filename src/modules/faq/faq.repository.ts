import { BadRequestException, Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { FAQ } from '@common/database/models/help-support-faq.model';
import { Attributes, Transaction, WhereOptions } from 'sequelize';
import { PostgresAbstractRepository } from '@common/helpers/postgres-abstract.repository';
import { Op } from 'sequelize';

@Injectable()
export class FAQRepository extends PostgresAbstractRepository<FAQ> {
    constructor(
        @InjectModel(FAQ)
        private readonly faqModel: typeof FAQ,
    ) {
        super(faqModel);
    }

    async findOne(
        id: number,
        transaction: Transaction
    ): Promise<FAQ | null> {
        return this.faqModel.findByPk(id, { transaction });
    }

    async findAll(
        transaction?: Transaction,
        where?: WhereOptions<Attributes<FAQ>>,
        include?: object[],
        includeHidden: boolean = false
    ): Promise<FAQ[]> {
        if (includeHidden) {
            return this.faqModel.findAll({ transaction });
        }
        return this.faqModel.findAll({
            where: { isShown: true, ...where },
            include,
            transaction,
        });
    }

    async findAllWithHidden(
        transaction: Transaction
    ): Promise<FAQ[]> {
        return this.faqModel.findAll({ transaction });
    }

    async createFAQ(
        data: Partial<FAQ>,
        transaction: Transaction
    ): Promise<FAQ> {
        return this.faqModel.create(
            {
                ...data,
                isShown: data.isShown ?? true,
            },
            { transaction },
        );
    }

    async updateFAQ(
        id: number,
        data: Partial<FAQ>,
        transaction: Transaction
    ): Promise<void> {
        await this.faqModel.update(
            data,
            {
                where: { id },
                transaction,
            },
        );
    }

    async deleteById(
        id: number,
        transaction: Transaction
    ): Promise<number> {
        return this.faqModel.destroy({
            where: { id },
            transaction,
        });
    }

    async toggleVisibility(id: number, transaction: Transaction): Promise<void> {
        const faq = await this.faqModel.findByPk(id, { transaction });
        if (!faq) {
          throw new BadRequestException(`FAQ with id ${id} not found`);
        }
        await faq.update(
          { isShown: !faq.isShown },
          { transaction }
        );
      }
      

    async findLastFAQ(transaction: Transaction): Promise<FAQ | null> {
        return this.faqModel.findOne({
            order: [['position', 'DESC']],
            transaction,
        });
    }

    async findAdjacentFAQ(
        currentPosition: number,
        direction: 'up' | 'down',
        transaction: Transaction
    ): Promise<FAQ | null> {
        return this.faqModel.findOne({
            where: {
                position: direction === 'up' ? currentPosition - 1 : currentPosition + 1,
            },
            transaction,
        });
    }
} 