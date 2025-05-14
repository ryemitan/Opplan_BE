import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Body,
  Param,
  UseGuards,
  Query,
} from '@nestjs/common';
import { ApiResponse, ApiTags } from '@nestjs/swagger';
import { FAQService } from './faq.service';
import { FAQ } from '@common/database/models/help-support-faq.model';
import { CreateFAQDto, UpdateFAQDto } from './dto/faq.dto';
import { OktaAuthGuard } from '@common/guards/okta-auth.guard';
import { FAQRepository } from './faq.repository';

@ApiTags('FAQ')
@Controller('faq')
@UseGuards(OktaAuthGuard)
export class FAQController {
  constructor(private readonly faqService: FAQService) {}

  @Get()
  @ApiResponse({ status: 200, description: 'Get all visible FAQs' })
  async getAllFAQs(@Query('showHidden') showHidden?: boolean): Promise<FAQ[]> {
    return this.faqService.getAllFAQs(showHidden);
  }

  @Get(':id')
  @ApiResponse({ status: 200, description: 'Get FAQ by ID' })
  @ApiResponse({ status: 400, description: 'FAQ not found' })
  async getFAQById(@Param('id') id: number): Promise<FAQ> {
    return this.faqService.getFAQById(id);
  }

  @Post()
  @ApiResponse({ status: 200, description: 'FAQ created successfully' })
  @ApiResponse({ status: 400, description: 'Failed to create FAQ' })
  async createFAQ(@Body() data: CreateFAQDto): Promise<FAQ> {
    return this.faqService.createFAQ(data);
  }

  @Put(':id')
  @ApiResponse({ status: 200, description: 'FAQ updated successfully' })
  @ApiResponse({ status: 400, description: 'Failed to update FAQ' })
  async updateFAQ(
    @Param('id') id: number,
    @Body() data: UpdateFAQDto,
  ): Promise<void> {
    await this.faqService.updateFAQ(id, data);
  }

  @Delete(':id')
  @ApiResponse({ status: 200, description: 'FAQ deleted successfully' })
  @ApiResponse({ status: 400, description: 'Failed to delete FAQ' })
  async deleteFAQ(@Param('id') id: number): Promise<void> {
    await this.faqService.deleteFaqAndReindex(id);
  }

  @Put(':id/visibility')
  @ApiResponse({
    status: 200,
    description: 'FAQ visibility toggled successfully',
  })
  @ApiResponse({ status: 400, description: 'Failed to toggle FAQ visibility' })
  async toggleFAQVisibility(@Param('id') id: number): Promise<void> {
    await this.faqService.toggleFAQVisibility(id);
  }

  @Put(':id/move/:direction')
  @ApiResponse({ status: 200, description: 'FAQ moved successfully' })
  @ApiResponse({ status: 400, description: 'Invalid move' })
  async moveFAQ(
    @Param('id') id: number,
    @Param('direction') direction: 'up' | 'down',
  ): Promise<void> {
    await this.faqService.moveFAQ(id, direction);
  }
}
