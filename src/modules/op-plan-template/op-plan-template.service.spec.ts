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
import { ESectionMoveDirection } from './enums/section-move-direction.enum';
import { CreateOpPlanTemplateDto } from './dto/create-op-plan-template.dto';
import { DuplicateOpPlanTemplateDto } from './dto/duplicate-op-plan-template.dto';
import { UpdateOpPlanTemplateDto } from './dto/update-op-plan-template.dto';
import { ETemplateItemType } from './enums/template-item-type.enum';
import { IdDtoMongo } from '../../common/validation/common.dto';
import { User } from '../../common/database/models/user.model';
import { RedisService } from '../redis/redis.service';
import { AuditLogService } from '../audit-log/audit-log.service';
import { AuditActorContextService } from '../audit-log/audit-actor-context.service';
import { OperationPlanService } from '../operation-plan/operation-plan.service';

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
        {
          provide: AuditLogService,
          useValue: {
            logCreate: jest.fn(),
            logAction: jest.fn(),
            logDelete: jest.fn(),
            logUpdate: jest.fn(),
          },
        },
        {
          provide: AuditActorContextService,
          useValue: { forUser: jest.fn().mockResolvedValue(null) },
        },
        {
          provide: OperationPlanService,
          useValue: {
            countOpPlansByTemplateId: jest.fn().mockResolvedValue(0),
            getTemplateIdsWithOpPlans: jest
              .fn()
              .mockResolvedValue(new Set<string>()),
          },
        },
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
        isDefault: false,
        updatedAt: now,
        changedByUser: null,
        createdAt: now,
        createdByUser: { id: 7, firstName: 'Ada', lastName: 'Lovelace' },
        editingUser: null,
        opPlanTitleFormat: null,
        hasCreatedOpPlans: false,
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
        // Source is a seeded default — the copy must NOT inherit the flag.
        isDefault: true,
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
        isDefault: false,
        createdByUser: { id: 7, firstName: 'Ada', lastName: 'Lovelace' },
        changedByUser: null,
      });
      expect(result).toEqual({
        id: 'dup456',
        name: 'Copy of My Template',
        status: EOpPlanTemplateStatus.UNPUBLISHED,
        isDefault: false,
        year: null,
        updatedAt: now,
        changedByUser: null,
        createdAt: now,
        createdByUser: { id: 7, firstName: 'Ada', lastName: 'Lovelace' },
        editingUser: null,
        opPlanTitleFormat: null,
        hasCreatedOpPlans: false,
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

    it('returns template details with sections (incl. derived serialNumber) and the current lock holder', async () => {
      const sections = [
        {
          uid: 's1',
          titleFormat: [{ kind: 'text', value: 'Section 1' }],
          order: 1,
          items: [],
        },
      ];
      repository.findById.mockResolvedValue(makeDoc({ sections }));
      redis.getTemplateEditLock.mockResolvedValue(holder);

      const result = await service.findOne('abc123');

      expect(result).toEqual(
        expect.objectContaining({
          id: 'abc123',
          name: 'My Template',
          sections: [
            {
              uid: 's1',
              titleFormat: [{ kind: 'text', value: 'Section 1' }],
              order: 1,
              serialNumber: 1,
              visibleForSubsidiary: false,
              items: [],
            },
          ],
          editingUser: holder,
        }),
      );
    });

    it('reports previewYear so clients need not decide the sample year', async () => {
      // AOP-6995: an unpublished template has no year, and the preview used to
      // sample the current one on each client. The rule itself is pinned in
      // `template-preview-year.util.spec.ts`; this pins that the details
      // response actually carries it.
      repository.findById.mockResolvedValue(makeDoc({ year: null }));
      redis.getTemplateEditLock.mockResolvedValue(null);

      const result = await service.findOne('abc123');

      expect(result.year).toBeNull();
      expect(result.previewYear).toBe(new Date().getFullYear() + 1);
    });

    it('reports previewYear as the published year for a published template', async () => {
      repository.findById.mockResolvedValue(
        makeDoc({ status: EOpPlanTemplateStatus.PUBLISHED, year: 2025 }),
      );
      redis.getTemplateEditLock.mockResolvedValue(null);

      const result = await service.findOne('abc123');

      expect(result.previewYear).toBe(2025);
    });

    it('returns table items typed and does not count them in subsection serial numbers', async () => {
      const sections = [
        {
          uid: 's1',
          titleFormat: [{ kind: 'text', value: 'Section 1' }],
          order: 1,
          items: [
            {
              uid: 'sub1',
              type: ETemplateItemType.SUBSECTION,
              order: 1,
              label: 'Objectives',
              required: false,
              predefinedText: [],
            },
            {
              uid: 'tbl1',
              type: ETemplateItemType.TABLE,
              order: 2,
              required: true,
              columns: [
                { uid: 'c1', label: 'Risk' },
                { uid: 'c2', label: 'Mitigant' },
              ],
            },
            {
              uid: 'sub2',
              type: ETemplateItemType.SUBSECTION,
              order: 3,
              label: 'Mandate',
              required: false,
              predefinedText: [],
            },
          ],
        },
      ];
      repository.findById.mockResolvedValue(makeDoc({ sections }));
      redis.getTemplateEditLock.mockResolvedValue(null);

      const result = await service.findOne('abc123');

      const items = result.sections[0].items;
      // Table entity: typed, label defaulted to '', columns preserved in
      // array order, and no serialNumber key at all.
      expect(items[1]).toEqual({
        uid: 'tbl1',
        type: ETemplateItemType.TABLE,
        order: 2,
        label: '',
        required: true,
        visibleForSubsidiary: false,
        columns: [
          { uid: 'c1', label: 'Risk' },
          { uid: 'c2', label: 'Mitigant' },
        ],
      });
      expect(items[1]).not.toHaveProperty('serialNumber');
      // Subsection numbering skips the table: sub2 is #2, not #3.
      expect(items.map((it: any) => it.serialNumber)).toEqual([
        1,
        undefined,
        2,
      ]);
    });

    it('renders a legacy `title` section as a single text segment with derived order/serial', async () => {
      const sections = [{ uid: 's1', title: 'Legacy Section', items: [] }];
      repository.findById.mockResolvedValue(makeDoc({ sections }));
      redis.getTemplateEditLock.mockResolvedValue(null);

      const result = await service.findOne('abc123');

      expect(result.sections).toEqual([
        {
          uid: 's1',
          titleFormat: [{ kind: 'text', value: 'Legacy Section' }],
          order: 1,
          serialNumber: 1,
          visibleForSubsidiary: false,
          items: [],
        },
      ]);
    });

    it('returns editingUser null when the template is not being edited', async () => {
      repository.findById.mockResolvedValue(makeDoc());
      redis.getTemplateEditLock.mockResolvedValue(null);

      const result = await service.findOne('abc123');

      expect(result.editingUser).toBeNull();
    });
  });

  describe('update', () => {
    const dto = {
      name: 'Updated Name',
      sections: [
        {
          uid: 'a',
          titleFormat: [{ kind: 'text' as const, value: 'A' }],
          order: 1,
          items: [],
        },
      ],
    };

    const makeTable = (uid: string, order: number, label?: string) => ({
      uid,
      type: ETemplateItemType.TABLE,
      order,
      ...(label !== undefined ? { label } : {}),
      required: false,
      columns: [{ uid: `${uid}-c1`, label: 'Risk' }],
    });

    const makeSubsection = (uid: string, order: number) => ({
      uid,
      type: ETemplateItemType.SUBSECTION,
      order,
      label: 'Subsection',
      required: false,
      predefinedText: [],
    });

    const sectionWith = (uid: string, title: string, items: unknown[]) => ({
      uid,
      titleFormat: [{ kind: 'text' as const, value: title }],
      order: 1,
      items,
    });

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

    it('throws BadRequestException when sections is empty', async () => {
      repository.findById.mockResolvedValue(makeDoc());
      repository.existsByNameExcludingId.mockResolvedValue(false);

      await expect(
        service.update('abc123', { ...dto, sections: [] }, user),
      ).rejects.toMatchObject({ response: { error_code: 220 } });
      expect(repository.updateById).not.toHaveBeenCalled();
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

    it('throws TABLE_LABEL_REQUIRED when a section has multiple tables and one lacks a label', async () => {
      repository.findById.mockResolvedValue(makeDoc());
      repository.existsByNameExcludingId.mockResolvedValue(false);

      const missing = {
        ...dto,
        sections: [
          sectionWith('a', 'A', [
            makeTable('t1', 1, 'Risks'),
            makeTable('t2', 2),
          ]),
        ],
      } as unknown as UpdateOpPlanTemplateDto;
      await expect(
        service.update('abc123', missing, user),
      ).rejects.toMatchObject({
        response: { error_code: 228, message: 'Label is required.' },
      });

      // Whitespace-only labels count as missing.
      const blank = {
        ...dto,
        sections: [
          sectionWith('a', 'A', [
            makeTable('t1', 1, 'Risks'),
            makeTable('t2', 2, '   '),
          ]),
        ],
      } as unknown as UpdateOpPlanTemplateDto;
      await expect(service.update('abc123', blank, user)).rejects.toMatchObject(
        {
          response: { error_code: 228 },
        },
      );
      expect(repository.updateById).not.toHaveBeenCalled();
    });

    it('allows unlabeled tables when each section has at most one', async () => {
      repository.findById.mockResolvedValue(makeDoc());
      repository.existsByNameExcludingId.mockResolvedValue(false);
      repository.updateById.mockResolvedValue(makeDoc());

      // One unlabeled table per section — across two sections — is fine, and
      // two tables in one section pass when both are labeled. Section A mixes
      // the unlabeled table with a subsection: only `table` items may join
      // the ≥2 count, so the sibling of another type must not trigger the
      // rule (pins the type-scoping named in the plan's Risks).
      const ok = {
        ...dto,
        sections: [
          sectionWith('a', 'A', [makeTable('t1', 1), makeSubsection('s1', 2)]),
          {
            ...sectionWith('b', 'B', [
              makeTable('t2', 1, 'Risks'),
              makeTable('t3', 2, 'Mitigants'),
            ]),
            order: 2,
          },
        ],
      } as unknown as UpdateOpPlanTemplateDto;

      await expect(service.update('abc123', ok, user)).resolves.toBeDefined();
      expect(repository.updateById).toHaveBeenCalled();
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
        sections: dto.sections,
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
        sections: dto.sections,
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

  // ── Section CRUD ──────────────────────────────────────────────────────────
  const textFormat = (value: string) => [{ kind: 'text' as const, value }];
  const makeSection = (uid: string, title: string, order: number) => ({
    uid,
    titleFormat: textFormat(title),
    order,
    items: [],
  });

  describe('createSection', () => {
    beforeEach(() => {
      repository.updateById.mockImplementation((_id, data) => makeDoc(data));
    });

    it('appends a section at the bottom with a generated uid, next order, and empty items', async () => {
      repository.findById.mockResolvedValue(
        makeDoc({ sections: [makeSection('a', 'A', 1)] }),
      );

      const result = await service.createSection(
        'abc123',
        { titleFormat: textFormat('B') },
        user,
      );

      const persisted = repository.updateById.mock.calls[0][1].sections;
      expect(persisted).toHaveLength(2);
      expect(persisted[1]).toEqual(
        expect.objectContaining({
          titleFormat: textFormat('B'),
          order: 2,
          items: [],
        }),
      );
      expect(typeof persisted[1].uid).toBe('string');
      expect(persisted[1].uid.length).toBeGreaterThan(0);

      expect(result.sections.map((s) => s.serialNumber)).toEqual([1, 2]);
      expect(redis.setTemplateEditLock).toHaveBeenCalledWith('abc123', holder);
    });

    it('throws ConflictException when the new name structurally duplicates an existing one', async () => {
      repository.findById.mockResolvedValue(
        makeDoc({ sections: [makeSection('a', 'Overview', 1)] }),
      );

      await expect(
        service.createSection(
          'abc123',
          { titleFormat: textFormat('  overview ') },
          user,
        ),
      ).rejects.toBeInstanceOf(ConflictException);
      expect(repository.updateById).not.toHaveBeenCalled();
    });

    it('throws BadRequestException when the template is published', async () => {
      repository.findById.mockResolvedValue(
        makeDoc({ status: EOpPlanTemplateStatus.PUBLISHED }),
      );

      await expect(
        service.createSection('abc123', { titleFormat: textFormat('B') }, user),
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    it('throws EDITING_SESSION_EXPIRED when locked by another user', async () => {
      repository.findById.mockResolvedValue(makeDoc());
      redis.getTemplateEditLock.mockResolvedValue(otherHolder);

      await expect(
        service.createSection('abc123', { titleFormat: textFormat('B') }, user),
      ).rejects.toMatchObject({
        response: { error_code: 217, editingUser: otherHolder },
      });
      expect(repository.updateById).not.toHaveBeenCalled();
    });
  });

  describe('updateSection', () => {
    beforeEach(() => {
      repository.updateById.mockImplementation((_id, data) => makeDoc(data));
    });

    it('throws NotFoundException for an unknown section uid', async () => {
      repository.findById.mockResolvedValue(
        makeDoc({ sections: [makeSection('a', 'A', 1)] }),
      );

      await expect(
        service.updateSection(
          'abc123',
          'missing',
          { titleFormat: textFormat('X') },
          user,
        ),
      ).rejects.toBeInstanceOf(NotFoundException);
    });

    it('replaces only the target section title', async () => {
      repository.findById.mockResolvedValue(
        makeDoc({
          sections: [makeSection('a', 'A', 1), makeSection('b', 'B', 2)],
        }),
      );

      await service.updateSection(
        'abc123',
        'b',
        { titleFormat: textFormat('B renamed') },
        user,
      );

      const persisted = repository.updateById.mock.calls[0][1].sections;
      expect(persisted[0].titleFormat).toEqual(textFormat('A'));
      expect(persisted[1].titleFormat).toEqual(textFormat('B renamed'));
    });

    it('throws ConflictException when the rename collides with another section', async () => {
      repository.findById.mockResolvedValue(
        makeDoc({
          sections: [makeSection('a', 'A', 1), makeSection('b', 'B', 2)],
        }),
      );

      await expect(
        service.updateSection(
          'abc123',
          'b',
          { titleFormat: textFormat('a') },
          user,
        ),
      ).rejects.toBeInstanceOf(ConflictException);
      expect(repository.updateById).not.toHaveBeenCalled();
    });
  });

  describe('deleteSection', () => {
    beforeEach(() => {
      repository.updateById.mockImplementation((_id, data) => makeDoc(data));
    });

    it('throws BadRequestException when only one section remains', async () => {
      repository.findById.mockResolvedValue(
        makeDoc({ sections: [makeSection('a', 'A', 1)] }),
      );

      await expect(
        service.deleteSection('abc123', 'a', user),
      ).rejects.toMatchObject({ response: { error_code: 220 } });
      expect(repository.updateById).not.toHaveBeenCalled();
    });

    it('throws NotFoundException for an unknown section uid', async () => {
      repository.findById.mockResolvedValue(
        makeDoc({
          sections: [makeSection('a', 'A', 1), makeSection('b', 'B', 2)],
        }),
      );

      await expect(
        service.deleteSection('abc123', 'missing', user),
      ).rejects.toBeInstanceOf(NotFoundException);
    });

    it('throws NotFoundException (not the last-section guard) for an unknown uid when only one section remains', async () => {
      repository.findById.mockResolvedValue(
        makeDoc({ sections: [makeSection('a', 'A', 1)] }),
      );

      await expect(
        service.deleteSection('abc123', 'missing', user),
      ).rejects.toBeInstanceOf(NotFoundException);
      expect(repository.updateById).not.toHaveBeenCalled();
    });

    it('removes the section and re-compacts the remaining order', async () => {
      repository.findById.mockResolvedValue(
        makeDoc({
          sections: [
            makeSection('a', 'A', 1),
            makeSection('b', 'B', 2),
            makeSection('c', 'C', 3),
          ],
        }),
      );

      const result = await service.deleteSection('abc123', 'b', user);

      const persisted = repository.updateById.mock.calls[0][1].sections;
      expect(persisted.map((s) => s.uid)).toEqual(['a', 'c']);
      expect(persisted.map((s) => s.order)).toEqual([1, 2]);
      expect(result.sections.map((s) => s.serialNumber)).toEqual([1, 2]);
    });
  });

  describe('moveSection', () => {
    beforeEach(() => {
      repository.updateById.mockImplementation((_id, data) => makeDoc(data));
    });

    it('moves a section down by swapping order with the next one', async () => {
      repository.findById.mockResolvedValue(
        makeDoc({
          sections: [makeSection('a', 'A', 1), makeSection('b', 'B', 2)],
        }),
      );

      const result = await service.moveSection(
        'abc123',
        'a',
        ESectionMoveDirection.DOWN,
        user,
      );

      const persisted = repository.updateById.mock.calls[0][1].sections;
      const byUid = Object.fromEntries(persisted.map((s) => [s.uid, s.order]));
      expect(byUid).toEqual({ a: 2, b: 1 });
      // Output is sorted by order, so B (now order 1) comes first.
      expect(result.sections.map((s) => s.uid)).toEqual(['b', 'a']);
    });

    it('is a no-op when moving the first section up', async () => {
      repository.findById.mockResolvedValue(
        makeDoc({
          sections: [makeSection('a', 'A', 1), makeSection('b', 'B', 2)],
        }),
      );

      const result = await service.moveSection(
        'abc123',
        'a',
        ESectionMoveDirection.UP,
        user,
      );

      expect(repository.updateById).not.toHaveBeenCalled();
      expect(result.sections.map((s) => s.uid)).toEqual(['a', 'b']);
    });

    it('throws NotFoundException for an unknown section uid', async () => {
      repository.findById.mockResolvedValue(
        makeDoc({ sections: [makeSection('a', 'A', 1)] }),
      );

      await expect(
        service.moveSection(
          'abc123',
          'missing',
          ESectionMoveDirection.DOWN,
          user,
        ),
      ).rejects.toBeInstanceOf(NotFoundException);
    });
  });

  const makeItem = (uid: string, order: number, overrides = {}) => ({
    uid,
    type: ETemplateItemType.SUBSECTION,
    order,
    label: 'Subsection',
    required: false,
    predefinedText: [],
    ...overrides,
  });

  const makeTextAreaItem = (uid: string, order: number, overrides = {}) => ({
    uid,
    type: ETemplateItemType.TEXT_AREA,
    order,
    label: 'Description',
    required: false,
    predefinedText: [],
    ...overrides,
  });

  describe('update — section items', () => {
    beforeEach(() => {
      repository.updateById.mockImplementation((_id, data) => makeDoc(data));
      repository.existsByNameExcludingId.mockResolvedValue(false);
    });

    it('persists items as sent and derives serialNumber from order', async () => {
      repository.findById.mockResolvedValue(
        makeDoc({ sections: [makeSection('a', 'A', 1)] }),
      );

      const items = [
        makeItem('i2', 2, { label: 'Mandate' }),
        makeItem('i1', 1, {
          label: 'Objectives',
          required: true,
          predefinedText: textFormat('Objectives for '),
        }),
      ];
      const result = await service.update(
        'abc123',
        {
          name: 'My Template',
          sections: [{ ...makeSection('a', 'A', 1), items }],
        } as unknown as UpdateOpPlanTemplateDto,
        user,
      );

      const persisted = repository.updateById.mock.calls[0][1].sections;
      expect(persisted[0].items).toEqual(items);

      // Entity output is sorted by order with derived serial numbers.
      expect(
        result.sections[0].items.map((it) => [
          it.uid,
          'serialNumber' in it ? it.serialNumber : null,
        ]),
      ).toEqual([
        ['i1', 1],
        ['i2', 2],
      ]);
      expect(result.sections[0].items[0]).toEqual(
        expect.objectContaining({
          type: 'subsection',
          label: 'Objectives',
          required: true,
          predefinedText: textFormat('Objectives for '),
        }),
      );
    });

    it('persists mixed items and numbers only subsections', async () => {
      repository.findById.mockResolvedValue(
        makeDoc({ sections: [makeSection('a', 'A', 1)] }),
      );

      const items = [
        makeItem('s1', 1, { label: 'Objectives' }),
        makeTextAreaItem('d1', 2, {
          predefinedText: [{ kind: 'text', value: 'Prefilled overview' }],
        }),
        makeItem('s2', 3, { label: 'Mandate' }),
      ];
      const result = await service.update(
        'abc123',
        {
          name: 'My Template',
          sections: [{ ...makeSection('a', 'A', 1), items }],
        } as unknown as UpdateOpPlanTemplateDto,
        user,
      );

      const persisted = repository.updateById.mock.calls[0][1].sections;
      expect(persisted[0].items).toEqual(items);

      // Subsection numbering skips the text-area item; the text-area
      // entity carries no serialNumber at all.
      expect(
        result.sections[0].items.map((it) => [
          it.uid,
          it.type,
          'serialNumber' in it ? it.serialNumber : null,
        ]),
      ).toEqual([
        ['s1', 'subsection', 1],
        ['d1', 'textArea', null],
        ['s2', 'subsection', 2],
      ]);
      expect(result.sections[0].items[1]).toEqual({
        uid: 'd1',
        type: 'textArea',
        order: 2,
        label: 'Description',
        required: false,
        visibleForSubsidiary: false,
        predefinedText: [{ kind: 'text', value: 'Prefilled overview' }],
      });
    });

    it('omits stored items with a pre-union type from the entity output', async () => {
      repository.findById.mockResolvedValue(
        makeDoc({ sections: [makeSection('a', 'A', 1)] }),
      );

      // A doc written before the 2026-07-07 contract rework can still carry a
      // `subsection-name` item; the read model must drop it, not emit null.
      const legacyItem = {
        uid: 'legacy1',
        type: 'subsection-name',
        order: 1,
        mandatory: false,
        predefinedText: [],
      };
      const items = [legacyItem, makeItem('s1', 2), makeTextAreaItem('d1', 3)];

      const result = await service.update(
        'abc123',
        {
          name: 'My Template',
          sections: [{ ...makeSection('a', 'A', 1), items }],
        } as unknown as UpdateOpPlanTemplateDto,
        user,
      );

      expect(
        result.sections[0].items.map((it) => [
          it.uid,
          it.type,
          'serialNumber' in it ? it.serialNumber : null,
        ]),
      ).toEqual([
        ['s1', 'subsection', 1],
        ['d1', 'textArea', null],
      ]);
      expect(result.sections[0].items).not.toContain(undefined);
    });
  });

  describe('template item DTO validation', () => {
    const validItem = {
      uid: 'i1',
      type: 'subsection',
      order: 1,
      label: 'Objectives',
      required: true,
      predefinedText: [
        { kind: 'text', value: 'Objectives for ' },
        { kind: 'token', token: 'CURRENT_YEAR' },
      ],
    };

    const makeUpdateDto = (items: unknown[]) =>
      plainToInstance(UpdateOpPlanTemplateDto, {
        name: 'Template',
        sections: [
          {
            uid: 'a',
            titleFormat: [{ kind: 'text', value: 'A' }],
            order: 1,
            items,
          },
        ],
      });

    it('accepts a complete subsection item (empty label and predefinedText allowed)', async () => {
      expect(await validate(makeUpdateDto([validItem]))).toHaveLength(0);

      expect(
        await validate(
          makeUpdateDto([{ ...validItem, label: '', predefinedText: [] }]),
        ),
      ).toHaveLength(0);

      // Draft subsections may omit the label entirely.
      const { label: _label, ...withoutLabel } = validItem;
      expect(await validate(makeUpdateDto([withoutLabel]))).toHaveLength(0);
    });

    it('rejects an unknown type, a bogus token, an empty text segment, and missing fields', async () => {
      expect(
        (await validate(makeUpdateDto([{ ...validItem, type: 'not-a-type' }])))
          .length,
      ).toBeGreaterThan(0);

      expect(
        (
          await validate(
            makeUpdateDto([
              {
                ...validItem,
                predefinedText: [{ kind: 'token', token: 'BOGUS_TOKEN' }],
              },
            ]),
          )
        ).length,
      ).toBeGreaterThan(0);

      expect(
        (
          await validate(
            makeUpdateDto([
              { ...validItem, predefinedText: [{ kind: 'text', value: '' }] },
            ]),
          )
        ).length,
      ).toBeGreaterThan(0);

      // Missing `label`, `required`, and `predefinedText`.
      expect(
        (
          await validate(
            makeUpdateDto([{ uid: 'i1', type: 'subsection', order: 1 }]),
          )
        ).length,
      ).toBeGreaterThan(0);
    });

    const validTextAreaItem = {
      uid: 'd1',
      type: 'textArea',
      order: 1,
      label: 'Description',
      required: false,
      predefinedText: [{ kind: 'text', value: 'Prefilled overview' }],
    };

    it('accepts a complete text-area item (empty predefinedText allowed)', async () => {
      expect(await validate(makeUpdateDto([validTextAreaItem]))).toHaveLength(
        0,
      );

      expect(
        await validate(
          makeUpdateDto([{ ...validTextAreaItem, predefinedText: [] }]),
        ),
      ).toHaveLength(0);
    });

    it('rejects a text-area item with an empty label', async () => {
      expect(
        (await validate(makeUpdateDto([{ ...validTextAreaItem, label: '' }])))
          .length,
      ).toBeGreaterThan(0);

      // Whitespace-only labels are trimmed before the non-empty check.
      expect(
        (
          await validate(
            makeUpdateDto([{ ...validTextAreaItem, label: '   ' }]),
          )
        ).length,
      ).toBeGreaterThan(0);

      // Deliberate asymmetry: an empty label stays valid for subsections.
      expect(
        await validate(makeUpdateDto([{ ...validItem, label: '' }])),
      ).toHaveLength(0);
    });

    it('rejects an item with an unknown type', async () => {
      const errors = await validate(
        makeUpdateDto([{ ...validTextAreaItem, type: 'not-a-type' }]),
      );
      expect(errors.length).toBeGreaterThan(0);
    });

    const validTableItem = {
      uid: 't1',
      type: 'table',
      order: 1,
      label: 'Risks',
      required: false,
      columns: [
        { uid: 'c1', label: 'Risk' },
        { uid: 'c2', label: 'Mitigant' },
      ],
    };

    it('accepts a complete table item (label optional, 1..11 columns)', async () => {
      expect(await validate(makeUpdateDto([validTableItem]))).toHaveLength(0);

      // Label may be omitted entirely on a single table (draft-optional).
      const { label: _label, ...withoutLabel } = validTableItem;
      expect(await validate(makeUpdateDto([withoutLabel]))).toHaveLength(0);

      // One column is the inclusive minimum; eleven is the inclusive maximum.
      const columns = (n: number) =>
        Array.from({ length: n }, (_, i) => ({
          uid: `c${i + 1}`,
          label: `Column ${i + 1}`,
        }));
      expect(
        await validate(
          makeUpdateDto([{ ...validTableItem, columns: columns(1) }]),
        ),
      ).toHaveLength(0);
      expect(
        await validate(
          makeUpdateDto([{ ...validTableItem, columns: columns(11) }]),
        ),
      ).toHaveLength(0);
    });

    it('rejects a table item with out-of-range, empty, or malformed columns', async () => {
      const columns = (n: number) =>
        Array.from({ length: n }, (_, i) => ({
          uid: `c${i + 1}`,
          label: `Column ${i + 1}`,
        }));

      // Zero columns (below the minimum) and twelve (above the maximum).
      expect(
        (await validate(makeUpdateDto([{ ...validTableItem, columns: [] }])))
          .length,
      ).toBeGreaterThan(0);
      expect(
        (
          await validate(
            makeUpdateDto([{ ...validTableItem, columns: columns(12) }]),
          )
        ).length,
      ).toBeGreaterThan(0);

      // Empty / whitespace-only column label (trimmed before the check).
      expect(
        (
          await validate(
            makeUpdateDto([
              { ...validTableItem, columns: [{ uid: 'c1', label: '' }] },
            ]),
          )
        ).length,
      ).toBeGreaterThan(0);
      expect(
        (
          await validate(
            makeUpdateDto([
              { ...validTableItem, columns: [{ uid: 'c1', label: '   ' }] },
            ]),
          )
        ).length,
      ).toBeGreaterThan(0);

      // Column missing its uid.
      expect(
        (
          await validate(
            makeUpdateDto([
              { ...validTableItem, columns: [{ label: 'Risk' }] },
            ]),
          )
        ).length,
      ).toBeGreaterThan(0);
    });

    it('rejects a table item missing required fields', async () => {
      // Missing `required` and `columns`.
      expect(
        (
          await validate(
            makeUpdateDto([{ uid: 't1', type: 'table', order: 1 }]),
          )
        ).length,
      ).toBeGreaterThan(0);

      // Non-boolean `required`.
      expect(
        (
          await validate(
            makeUpdateDto([{ ...validTableItem, required: 'yes' }]),
          )
        ).length,
      ).toBeGreaterThan(0);
    });

    it('accepts mixed subsection, description, and table items', async () => {
      expect(
        await validate(
          makeUpdateDto([
            validItem,
            { ...validTextAreaItem, order: 2 },
            { ...validTableItem, order: 3 },
          ]),
        ),
      ).toHaveLength(0);

      // Each entry validates against its own member DTO: segment-array
      // predefinedText on a description item is rejected...
      expect(
        (
          await validate(
            makeUpdateDto([
              {
                ...validTextAreaItem,
                predefinedText: [{ kind: 'token', token: 'CURRENT_YEAR' }],
              },
            ]),
          )
        ).length,
      ).toBeGreaterThan(0);

      // ...and a plain-string predefinedText on a subsection item is rejected.
      expect(
        (
          await validate(
            makeUpdateDto([{ ...validItem, predefinedText: 'plain string' }]),
          )
        ).length,
      ).toBeGreaterThan(0);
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
