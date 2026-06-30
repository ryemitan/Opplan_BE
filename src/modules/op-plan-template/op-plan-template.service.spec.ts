import { Test, TestingModule } from '@nestjs/testing';
import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { validate } from 'class-validator';
import { plainToInstance } from 'class-transformer';
import { OpPlanTemplateService } from './op-plan-template.service';
import { OpPlanTemplateRepository } from './repositories/op-plan-template.repository';
import { EOpPlanTemplateStatus } from './enums/op-plan-template-status.enum';
import { CreateOpPlanTemplateDto } from './dto/create-op-plan-template.dto';
import { DuplicateOpPlanTemplateDto } from './dto/duplicate-op-plan-template.dto';
import { IdDtoMongo } from '../../common/validation/common.dto';
import { User } from '../../common/database/models/user.model';
import { RedisService } from '../redis/redis.service';

describe('OpPlanTemplateService', () => {
  let service: OpPlanTemplateService;
  let repository: {
    existsByName: jest.Mock;
    existsByNameExcludingId: jest.Mock;
    create: jest.Mock;
    findAll: jest.Mock;
    findById: jest.Mock;
    updateById: jest.Mock;
    deleteById: jest.Mock;
  };
  let redis: {
    acquireTemplateEditLockIfFree: jest.Mock;
    setTemplateEditLock: jest.Mock;
    getTemplateEditLock: jest.Mock;
    getTemplateEditLocks: jest.Mock;
    deleteTemplateEditLock: jest.Mock;
  };

  const user = { id: 7, firstName: 'Ada', lastName: 'Lovelace' } as User;
  const holder = { id: 7, firstName: 'Ada', lastName: 'Lovelace' };
  const otherHolder = { id: 99, firstName: 'Bob', lastName: 'Smith' };
  const now = new Date('2026-06-22T10:00:00.000Z');

  const makeDoc = (overrides = {}) => ({
    _id: 'abc123',
    name: 'My Template',
    status: EOpPlanTemplateStatus.UNPUBLISHED,
    year: null,
    changedByUser: null,
    createdByUser: { id: 7, firstName: 'Ada', lastName: 'Lovelace' },
    sections: [],
    createdAt: now,
    updatedAt: now,
    ...overrides,
  });

  beforeEach(async () => {
    repository = {
      existsByName: jest.fn(),
      existsByNameExcludingId: jest.fn(),
      create: jest.fn(),
      findAll: jest.fn(),
      findById: jest.fn(),
      updateById: jest.fn(),
      deleteById: jest.fn(),
    };

    redis = {
      acquireTemplateEditLockIfFree: jest.fn().mockResolvedValue(true),
      setTemplateEditLock: jest.fn().mockResolvedValue(undefined),
      getTemplateEditLock: jest.fn().mockResolvedValue(null),
      getTemplateEditLocks: jest.fn().mockResolvedValue(new Map()),
      deleteTemplateEditLock: jest.fn().mockResolvedValue(undefined),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        OpPlanTemplateService,
        { provide: OpPlanTemplateRepository, useValue: repository },
        { provide: RedisService, useValue: redis },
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
      repository.create.mockResolvedValue(makeDoc());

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
        editingUser: null,
        opPlanTitleFormat: null,
      });
    });
  });

  describe('duplicate', () => {
    const dto: DuplicateOpPlanTemplateDto = { name: 'Copy of My Template' };

    it('throws NotFoundException when the source template does not exist', async () => {
      repository.findById.mockResolvedValue(null);

      await expect(
        service.duplicate('abc123', dto, user),
      ).rejects.toBeInstanceOf(NotFoundException);
      expect(repository.findById).toHaveBeenCalledWith('abc123');
      expect(repository.create).not.toHaveBeenCalled();
    });

    it('throws ConflictException when a template with the new name already exists', async () => {
      repository.findById.mockResolvedValue({
        toObject: () => ({ _id: 'abc123', name: 'Original' }),
      });
      repository.existsByName.mockResolvedValue(true);

      await expect(
        service.duplicate('abc123', dto, user),
      ).rejects.toBeInstanceOf(ConflictException);
      expect(repository.existsByName).toHaveBeenCalledWith(
        'Copy of My Template',
      );
      expect(repository.create).not.toHaveBeenCalled();
    });

    it('copies the source fields and overrides name, status, year, and creator', async () => {
      const sourceData = {
        _id: 'abc123',
        __v: 0,
        name: 'Original',
        status: EOpPlanTemplateStatus.PUBLISHED,
        year: 2026,
        sections: [{ title: 'Section 1' }],
        changedByUser: { id: 2, firstName: 'Last', lastName: 'Editor' },
        createdByUser: { id: 1, firstName: 'Orig', lastName: 'Author' },
        // Stale lock field from an old document — must be stripped on copy.
        editingUser: { id: 3, firstName: 'Busy', lastName: 'Editor' },
        createdAt: new Date('2020-01-01T00:00:00.000Z'),
        updatedAt: new Date('2021-01-01T00:00:00.000Z'),
      };
      repository.findById.mockResolvedValue({
        toObject: () => sourceData,
      });
      repository.existsByName.mockResolvedValue(false);
      repository.create.mockResolvedValue({
        _id: 'dup456',
        name: 'Copy of My Template',
        status: EOpPlanTemplateStatus.UNPUBLISHED,
        year: null,
        sections: [{ title: 'Section 1' }],
        changedByUser: null,
        createdByUser: { id: 7, firstName: 'Ada', lastName: 'Lovelace' },
        createdAt: now,
        updatedAt: now,
      });

      const result = await service.duplicate('abc123', dto, user);

      expect(repository.create).toHaveBeenCalledWith({
        sections: [{ title: 'Section 1' }],
        name: 'Copy of My Template',
        status: EOpPlanTemplateStatus.UNPUBLISHED,
        year: null,
        createdByUser: { id: 7, firstName: 'Ada', lastName: 'Lovelace' },
        changedByUser: null,
      });
      expect(result).toEqual({
        id: 'dup456',
        name: 'Copy of My Template',
        status: EOpPlanTemplateStatus.UNPUBLISHED,
        year: null,
        updatedAt: now,
        changedByUser: null,
        createdAt: now,
        createdByUser: { id: 7, firstName: 'Ada', lastName: 'Lovelace' },
        editingUser: null,
        opPlanTitleFormat: null,
      });
    });
  });

  describe('findAll', () => {
    it('delegates to the repository and enriches rows with the Redis lock', async () => {
      const page = {
        rows: [{ id: 'abc123', name: 'My Template', editingUser: null }],
        count: 1,
      };
      repository.findAll.mockResolvedValue(page);
      redis.getTemplateEditLocks.mockResolvedValue(
        new Map([['abc123', otherHolder]]),
      );

      const result = await service.findAll({ page: 1, limit: 10 });

      expect(repository.findAll).toHaveBeenCalledWith({ page: 1, limit: 10 });
      expect(redis.getTemplateEditLocks).toHaveBeenCalledWith(['abc123']);
      expect(result.rows[0].editingUser).toEqual(otherHolder);
    });

    it('leaves editingUser null for rows that have no active lock', async () => {
      const page = {
        rows: [
          { id: 'locked', name: 'A', editingUser: null },
          { id: 'free', name: 'B', editingUser: null },
        ],
        count: 2,
      };
      repository.findAll.mockResolvedValue(page);
      redis.getTemplateEditLocks.mockResolvedValue(
        new Map([
          ['locked', otherHolder],
          ['free', null],
        ]),
      );

      const result = await service.findAll({ page: 1, limit: 10 });

      expect(result.rows[0].editingUser).toEqual(otherHolder);
      expect(result.rows[1].editingUser).toBeNull();
    });
  });

  describe('findOne', () => {
    it('throws NotFoundException when template does not exist', async () => {
      repository.findById.mockResolvedValue(null);

      await expect(service.findOne('abc123')).rejects.toBeInstanceOf(
        NotFoundException,
      );
    });

    it('returns template details with sections and the current lock holder', async () => {
      const sections = [{ uid: 's1', title: 'Section 1', items: [] }];
      repository.findById.mockResolvedValue(makeDoc({ sections }));
      redis.getTemplateEditLock.mockResolvedValue(holder);

      const result = await service.findOne('abc123');

      expect(result).toEqual(
        expect.objectContaining({
          id: 'abc123',
          name: 'My Template',
          sections,
          editingUser: holder,
        }),
      );
    });

    it('returns editingUser null when the template is not being edited', async () => {
      repository.findById.mockResolvedValue(makeDoc());
      redis.getTemplateEditLock.mockResolvedValue(null);

      const result = await service.findOne('abc123');

      expect(result.editingUser).toBeNull();
    });
  });

  describe('update', () => {
    const dto = { name: 'Updated Name', sections: [] };

    it('throws NotFoundException when template does not exist', async () => {
      repository.findById.mockResolvedValue(null);

      await expect(service.update('abc123', dto, user)).rejects.toBeInstanceOf(
        NotFoundException,
      );
    });

    it('throws BadRequestException when template is published', async () => {
      repository.findById.mockResolvedValue(
        makeDoc({ status: EOpPlanTemplateStatus.PUBLISHED }),
      );

      await expect(service.update('abc123', dto, user)).rejects.toBeInstanceOf(
        BadRequestException,
      );
    });

    it('throws ConflictException when name is taken by another template', async () => {
      repository.findById.mockResolvedValue(makeDoc());
      repository.existsByNameExcludingId.mockResolvedValue(true);

      await expect(service.update('abc123', dto, user)).rejects.toBeInstanceOf(
        ConflictException,
      );
      expect(repository.existsByNameExcludingId).toHaveBeenCalledWith(
        'Updated Name',
        'abc123',
      );
    });

    it('throws EDITING_SESSION_EXPIRED when the lock was taken over by another user', async () => {
      repository.findById.mockResolvedValue(makeDoc());
      redis.getTemplateEditLock.mockResolvedValue(otherHolder);

      await expect(service.update('abc123', dto, user)).rejects.toMatchObject({
        response: {
          error_code: 217,
          editingUser: otherHolder,
        },
      });
      expect(repository.updateById).not.toHaveBeenCalled();
      expect(redis.setTemplateEditLock).not.toHaveBeenCalled();
    });

    it('allows update and refreshes the lock when held by the same user', async () => {
      repository.findById.mockResolvedValue(makeDoc());
      redis.getTemplateEditLock.mockResolvedValue(holder);
      repository.existsByNameExcludingId.mockResolvedValue(false);
      repository.updateById.mockResolvedValue(
        makeDoc({ name: 'Updated Name' }),
      );

      const result = await service.update('abc123', dto, user);

      expect(result.name).toBe('Updated Name');
      expect(result.editingUser).toEqual(holder);
      expect(redis.setTemplateEditLock).toHaveBeenCalledWith('abc123', holder);
    });

    it('updates and returns template details (lock free)', async () => {
      repository.findById.mockResolvedValue(makeDoc());
      redis.getTemplateEditLock.mockResolvedValue(null);
      repository.existsByNameExcludingId.mockResolvedValue(false);
      repository.updateById.mockResolvedValue(
        makeDoc({ name: 'Updated Name' }),
      );

      const result = await service.update('abc123', dto, user);

      expect(repository.updateById).toHaveBeenCalledWith('abc123', {
        name: 'Updated Name',
        sections: [],
        changedByUser: { id: 7, firstName: 'Ada', lastName: 'Lovelace' },
      });
      expect(result.name).toBe('Updated Name');
      expect(redis.setTemplateEditLock).toHaveBeenCalledWith('abc123', holder);
    });

    it('persists opPlanTitleFormat when provided', async () => {
      const titleFormat = [{ kind: 'text' as const, value: 'Plan' }];
      repository.findById.mockResolvedValue(makeDoc());
      redis.getTemplateEditLock.mockResolvedValue(null);
      repository.existsByNameExcludingId.mockResolvedValue(false);
      repository.updateById.mockResolvedValue(
        makeDoc({ name: 'Updated Name' }),
      );

      await service.update(
        'abc123',
        { ...dto, opPlanTitleFormat: titleFormat },
        user,
      );

      expect(repository.updateById).toHaveBeenCalledWith('abc123', {
        name: 'Updated Name',
        sections: [],
        changedByUser: { id: 7, firstName: 'Ada', lastName: 'Lovelace' },
        opPlanTitleFormat: titleFormat,
      });
    });
  });

  describe('acquireLock', () => {
    it('throws NotFoundException when template does not exist', async () => {
      repository.findById.mockResolvedValue(null);

      await expect(service.acquireLock('abc123', user)).rejects.toBeInstanceOf(
        NotFoundException,
      );
    });

    it('throws BadRequestException when template is published', async () => {
      repository.findById.mockResolvedValue(
        makeDoc({ status: EOpPlanTemplateStatus.PUBLISHED }),
      );

      await expect(service.acquireLock('abc123', user)).rejects.toBeInstanceOf(
        BadRequestException,
      );
    });

    it('throws ConflictException when locked by another user', async () => {
      repository.findById.mockResolvedValue(makeDoc());
      redis.acquireTemplateEditLockIfFree.mockResolvedValue(false);
      redis.getTemplateEditLock.mockResolvedValue(otherHolder);

      await expect(service.acquireLock('abc123', user)).rejects.toMatchObject({
        response: {
          error_code: 214,
          editingUser: otherHolder,
        },
      });
    });

    it('claims the lock when it is free', async () => {
      repository.findById.mockResolvedValue(makeDoc());
      redis.acquireTemplateEditLockIfFree.mockResolvedValue(true);

      await service.acquireLock('abc123', user);

      expect(redis.acquireTemplateEditLockIfFree).toHaveBeenCalledWith(
        'abc123',
        holder,
      );
    });

    it('re-takes the lock when it is already held by the same user', async () => {
      repository.findById.mockResolvedValue(makeDoc());
      redis.acquireTemplateEditLockIfFree.mockResolvedValue(false);
      redis.getTemplateEditLock.mockResolvedValue(holder);

      await expect(
        service.acquireLock('abc123', user),
      ).resolves.toBeUndefined();
      expect(redis.setTemplateEditLock).toHaveBeenCalledWith('abc123', holder);
    });

    it('takes the lock when it expired between the NX claim and the read', async () => {
      repository.findById.mockResolvedValue(makeDoc());
      redis.acquireTemplateEditLockIfFree.mockResolvedValue(false);
      redis.getTemplateEditLock.mockResolvedValue(null);

      await expect(
        service.acquireLock('abc123', user),
      ).resolves.toBeUndefined();
      expect(redis.setTemplateEditLock).toHaveBeenCalledWith('abc123', holder);
    });
  });

  describe('delete', () => {
    it('throws NotFoundException when template does not exist', async () => {
      repository.findById.mockResolvedValue(null);

      await expect(service.delete('abc123', user)).rejects.toBeInstanceOf(
        NotFoundException,
      );
      expect(repository.deleteById).not.toHaveBeenCalled();
    });

    it('throws BadRequestException when template is published', async () => {
      repository.findById.mockResolvedValue(
        makeDoc({ status: EOpPlanTemplateStatus.PUBLISHED }),
      );

      await expect(service.delete('abc123', user)).rejects.toBeInstanceOf(
        BadRequestException,
      );
      expect(repository.deleteById).not.toHaveBeenCalled();
    });

    it('throws ConflictException when template is being edited by another user', async () => {
      repository.findById.mockResolvedValue(makeDoc());
      redis.getTemplateEditLock.mockResolvedValue(otherHolder);

      await expect(service.delete('abc123', user)).rejects.toMatchObject({
        response: {
          error_code: 214,
          editingUser: otherHolder,
        },
      });
      expect(repository.deleteById).not.toHaveBeenCalled();
    });

    it('allows deletion when locked by the same user and clears the lock', async () => {
      repository.findById.mockResolvedValue(makeDoc());
      redis.getTemplateEditLock.mockResolvedValue(holder);
      repository.deleteById.mockResolvedValue(undefined);

      await service.delete('abc123', user);

      expect(repository.deleteById).toHaveBeenCalledWith('abc123');
      expect(redis.deleteTemplateEditLock).toHaveBeenCalledWith('abc123');
    });

    it('deletes an unpublished template with no editing lock', async () => {
      repository.findById.mockResolvedValue(makeDoc());
      redis.getTemplateEditLock.mockResolvedValue(null);
      repository.deleteById.mockResolvedValue(undefined);

      await service.delete('abc123', user);

      expect(repository.deleteById).toHaveBeenCalledWith('abc123');
    });
  });

  describe('releaseLock', () => {
    it('throws NotFoundException when template does not exist', async () => {
      repository.findById.mockResolvedValue(null);

      await expect(service.releaseLock('abc123', user)).rejects.toBeInstanceOf(
        NotFoundException,
      );
    });

    it('is a no-op when the lock has already expired', async () => {
      repository.findById.mockResolvedValue(makeDoc());
      redis.getTemplateEditLock.mockResolvedValue(null);

      await expect(
        service.releaseLock('abc123', user),
      ).resolves.toBeUndefined();
      expect(redis.deleteTemplateEditLock).toHaveBeenCalledWith('abc123');
    });

    it('throws BadRequestException when locked by another user', async () => {
      repository.findById.mockResolvedValue(makeDoc());
      redis.getTemplateEditLock.mockResolvedValue(otherHolder);

      await expect(service.releaseLock('abc123', user)).rejects.toBeInstanceOf(
        BadRequestException,
      );
      expect(redis.deleteTemplateEditLock).not.toHaveBeenCalled();
    });

    it('releases the lock when held by the same user', async () => {
      repository.findById.mockResolvedValue(makeDoc());
      redis.getTemplateEditLock.mockResolvedValue(holder);

      await service.releaseLock('abc123', user);

      expect(redis.deleteTemplateEditLock).toHaveBeenCalledWith('abc123');
    });
  });

  describe('IdDtoMongo validation', () => {
    it('rejects an invalid MongoDB ObjectId', async () => {
      const dto = plainToInstance(IdDtoMongo, { id: 'bad-id' });
      const errors = await validate(dto);

      expect(errors.length).toBeGreaterThan(0);
      expect(errors[0].constraints).toEqual(
        expect.objectContaining({ isMongoId: 'Invalid MongoDB ObjectId' }),
      );
    });

    it('accepts a valid MongoDB ObjectId', async () => {
      const dto = plainToInstance(IdDtoMongo, {
        id: '66a1e8c74d373f766447957c',
      });
      const errors = await validate(dto);

      expect(errors).toHaveLength(0);
    });
  });
});
