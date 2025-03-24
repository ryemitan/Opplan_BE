import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { FAQ } from '@common/database/models/help-support-faq.model';
import { Transaction } from 'sequelize';

@Injectable()
export class FAQRepository {
  constructor(
    @InjectModel(FAQ)
    private faqModel: typeof FAQ,
  ) {}

  async findAll(includeHidden: boolean = false): Promise<FAQ[]> {
    if (includeHidden) {
      return this.faqModel.findAll();
    }
    return this.faqModel.findAll({
      where: { isShown: true }
    });
  }

  async findOne(id: number): Promise<FAQ> {
    return this.faqModel.findOne({
      where: { id }
    });
  }

  async create(data: Partial<FAQ>, transaction?: Transaction): Promise<FAQ> {
    return this.faqModel.create(
      {
        ...data,
        isShown: data.isShown ?? true
      },
      { transaction }
    );
  }

  async update(id: number, data: Partial<FAQ>, transaction?: Transaction): Promise<void> {
    await this.faqModel.update(
      data,
      {
        where: { id },
        transaction
      }
    );
  }

  async delete(id: number, transaction?: Transaction): Promise<void> {
    await this.faqModel.update(
      { isShown: false },
      {
        where: { id },
        transaction
      }
    );
  }
} 