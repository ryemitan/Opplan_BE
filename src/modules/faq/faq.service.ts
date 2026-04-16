import { Injectable, BadRequestException } from '@nestjs/common';
import { FAQRepository } from './faq.repository';
import { FAQ } from '@common/database/models/help-support-faq.model';
import { Sequelize } from 'sequelize-typescript';
import { CreateFAQDto, UpdateFAQDto } from './dto/faq.dto';
import { dir } from 'console';

@Injectable()
export class FAQService {
  constructor(
    private readonly faqRepository: FAQRepository,
    private readonly sequelize: Sequelize,
  ) {}

  async getAllFAQs(showHidden: boolean = false): Promise<FAQ[]> {
    const transaction = await this.sequelize.transaction();
    try {
      const faqs = await this.faqRepository.findAll(
        transaction,
        {},
        [],
        showHidden,
      );
      await transaction.commit();
      return faqs;
    } catch (error) {
      await transaction.rollback();
      throw new BadRequestException(`Failed to get FAQs: ${error.message}`);
    }
  }

  async getFAQById(id: number): Promise<FAQ> {
    const transaction = await this.sequelize.transaction();
    try {
      const faq = await this.faqRepository.findOne(id, transaction);
      if (!faq) {
        throw new BadRequestException('FAQ not found');
      }
      await transaction.commit();
      return faq;
    } catch (err) {
      await transaction.rollback();
      throw err;
    }
  }

  async createFAQ(data: CreateFAQDto): Promise<FAQ> {
    const transaction = await this.sequelize.transaction();
    try {
      const lastFAQ = await this.faqRepository.findLastFAQ(transaction);
      const newPosition = lastFAQ ? lastFAQ.position + 1 : 1;

      const faq = await this.faqRepository.createFAQ(
        { ...data, position: newPosition },
        transaction,
      );

      await transaction.commit();
      return faq;
    } catch (error) {
      await transaction.rollback();
      throw new BadRequestException(`Failed to create FAQ: ${error.message}`);
    }
  }

  async updateFAQ(id: number, data: UpdateFAQDto): Promise<void> {
    const transaction = await this.sequelize.transaction();
    try {
      const faq = await this.faqRepository.findOne(id, transaction);
      if (!faq) {
        throw new BadRequestException('FAQ not found');
      }
      await this.faqRepository.updateFAQ(id, data, transaction);
      await transaction.commit();
    } catch (error) {
      await transaction.rollback();
      throw error instanceof BadRequestException
        ? error
        : new BadRequestException(`Failed to update FAQ: ${error.message}`);
    }
  }

  async deleteFaqAndReindex(id: number): Promise<void> {
    const transaction = await this.sequelize.transaction();

    try {
      await this.faqRepository.deleteById(id, transaction);
      const faqs = await this.faqRepository.findAll(transaction, {}, [], true);
      await Promise.all(
        faqs.map((faq, index) =>
          faq.update({ position: index + 1 }, { transaction }),
        ),
      );

      await transaction.commit();
    } catch (error) {
      await transaction.rollback();
      throw error;
    }
  }

  async toggleFAQVisibility(id: number): Promise<void> {
    const transaction = await this.sequelize.transaction();
    try {
      await this.faqRepository.toggleVisibility(id, transaction);
      await transaction.commit();
    } catch (error) {
      await transaction.rollback();
      throw new BadRequestException(
        `Failed to toggle FAQ visibility: ${error.message}`,
      );
    }
  }

  async moveFAQ(id: number, direction: 'up' | 'down'): Promise<void> {
    const transaction = await this.sequelize.transaction();
    try {
      const faq = await this.faqRepository.findOne(id, transaction);
      if (!faq) throw new BadRequestException(`FAQ not found`);
      const targetFaq = await this.faqRepository.findAdjacentFAQ(
        faq.position,
        direction,
        transaction,
      );
      if (!targetFaq) {
        await transaction.commit();
        return;
      }
      const tempPosition = faq.position;
      await faq.update({ position: targetFaq.position }, { transaction });
      await targetFaq.update({ position: tempPosition }, { transaction });
      await transaction.commit();
    } catch (error) {
      await transaction.rollback();
      throw new BadRequestException(`Failed to move FAQ: ${error.message}`);
    }
  }
}
