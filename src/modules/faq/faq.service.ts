import { Injectable, BadRequestException } from '@nestjs/common';
import { FAQRepository } from './faq.repository';
import { FAQ } from '@common/database/models/help-support-faq.model';
import { Sequelize } from 'sequelize-typescript';

@Injectable()
export class FAQService {
  constructor(
    private readonly faqRepository: FAQRepository,
    private readonly sequelize: Sequelize,
  ) {}

  async getAllFAQs(showHidden: boolean = false): Promise<FAQ[]> {
    if (showHidden) {
      return this.faqRepository.findAll(true);
    }
    return this.faqRepository.findAll();
  }

  async getFAQById(id: number): Promise<FAQ> {
    const faq = await this.faqRepository.findOne(id);
    if (!faq) {
      throw new BadRequestException('FAQ not found');
    }
    return faq;
  }

  async createFAQ(data: { title: string; description: string }): Promise<FAQ> {
    const transaction = await this.sequelize.transaction();
    try {
      const faq = await this.faqRepository.create(data, transaction);
      await transaction.commit();
      return faq;
    } catch (error) {
      await transaction.rollback();
      throw new BadRequestException('Failed to create FAQ');
    }
  }

  async updateFAQ(id: number, data: Partial<FAQ>): Promise<void> {
    const transaction = await this.sequelize.transaction();
    try {
      const faq = await this.faqRepository.findOne(id);
      if (!faq) {
        throw new BadRequestException('FAQ not found');
      }
      await this.faqRepository.update(id, data, transaction);
      await transaction.commit();
    } catch (error) {
      await transaction.rollback();
      throw new BadRequestException('Failed to update FAQ');
    }
  }

  async deleteFAQ(id: number): Promise<void> {
    const transaction = await this.sequelize.transaction();
    try {
      const faq = await this.faqRepository.findOne(id);
      if (!faq) {
        throw new BadRequestException('FAQ not found');
      }
      await this.faqRepository.delete(id, transaction);
      await transaction.commit();
    } catch (error) {
      await transaction.rollback();
      throw new BadRequestException('Failed to delete FAQ');
    }
  }

  async toggleVisibility(id: number): Promise<void> {
    const transaction = await this.sequelize.transaction();
    try {
      const faq = await this.faqRepository.findOne(id);
      if (!faq) {
        throw new BadRequestException('FAQ not found');
      }
      await this.faqRepository.update(
        id, 
        { isShown: !faq.isShown }, 
        transaction
      );
      await transaction.commit();
    } catch (error) {
      await transaction.rollback();
      throw new BadRequestException('Failed to toggle FAQ visibility');
    }
  }
} 