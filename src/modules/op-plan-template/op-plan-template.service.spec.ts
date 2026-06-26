import { Test, TestingModule } from '@nestjs/testing';
import { ConflictException } from '@nestjs/common';
import { OpPlanTemplateService } from './op-plan-template.service';
import { OpPlanTemplateRepository } from './repositories/op-plan-template.repository';
import { EOpPlanTemplateStatus } from './enums/op-plan-template-status.enum';
import { CreateOpPlanTemplateDto } from './dto/create-op-plan-template.dto';
import { User } from '../../common/database/models/user.model';

describe('OpPlanTemplateService', () => {
  let service: OpPlanTemplateService;
  let repository: {
    existsByName: jest.Mock;
    create: jest.Mock;
    findAll: jest.Mock;
  };

  const user = { id: 7, firstName: 'Ada', lastName: 'Lovelace' } as User;

  beforeEach(async () => {
    repository = {
      existsByName: jest.fn(),
      create: jest.fn(),
      findAll: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        OpPlanTemplateService,
        { provide: OpPlanTemplateRepository, useValue: repository },
      ],
    }).compile();

    service = module.get<OpPlanTemplateService>(OpPlanTemplateService);
  });

  describe('create', () => {
    const dto: CreateOpPlanTemplateDto = { name: 'My Template' };

    it('throws ConflictException when a template with the same name exists', async () => {
      repository.existsByName.mockResolvedValue(true);

      await expect(service.create(dto, user)).rejects.toBeInstanceOf(
        ConflictException,
      );
      expect(repository.existsByName).toHaveBeenCalledWith('My Template');
      expect(repository.create).not.toHaveBeenCalled();
    });

    it('surfaces the exact uniqueness error message from the vocabulary', async () => {
      repository.existsByName.mockResolvedValue(true);

      await expect(service.create(dto, user)).rejects.toMatchObject({
        response: {
          message:
            'A template with this name already exists. Please choose a different name.',
        },
      });
    });

    it('creates an Unpublished template with no year and the current user as creator', async () => {
      repository.existsByName.mockResolvedValue(false);
      const now = new Date('2026-06-22T10:00:00.000Z');
      repository.create.mockResolvedValue({
        _id: 'abc123',
        name: 'My Template',
        status: EOpPlanTemplateStatus.UNPUBLISHED,
        year: null,
        changedByUser: null,
        createdByUser: { id: 7, firstName: 'Ada', lastName: 'Lovelace' },
        createdAt: now,
        updatedAt: now,
      });

      const result = await service.create(dto, user);

      expect(repository.create).toHaveBeenCalledWith({
        name: 'My Template',
        status: EOpPlanTemplateStatus.UNPUBLISHED,
        year: null,
        createdByUser: { id: 7, firstName: 'Ada', lastName: 'Lovelace' },
      });
      expect(result).toEqual({
        id: 'abc123',
        name: 'My Template',
        status: EOpPlanTemplateStatus.UNPUBLISHED,
        year: null,
        updatedAt: now,
        changedByUser: null,
        createdAt: now,
        createdByUser: { id: 7, firstName: 'Ada', lastName: 'Lovelace' },
      });
    });
  });

  describe('findAll', () => {
    it('delegates to the repository', async () => {
      const page = { rows: [], count: 0 };
      repository.findAll.mockResolvedValue(page);

      await expect(service.findAll({ page: 1, limit: 10 })).resolves.toBe(page);
      expect(repository.findAll).toHaveBeenCalledWith({ page: 1, limit: 10 });
    });
  });
});
