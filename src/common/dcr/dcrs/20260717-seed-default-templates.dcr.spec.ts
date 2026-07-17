import { INestApplicationContext } from '@nestjs/common';
import { AppLogger } from '@modules/app-logger/app-logger.service';
import { EOpPlanTemplateStatus } from '@modules/op-plan-template/enums/op-plan-template-status.enum';
import { OpPlanTemplateRepository } from '@modules/op-plan-template/repositories/op-plan-template.repository';
import { DCR_20260717_SEED_DEFAULT_TEMPLATES } from './20260717-seed-default-templates.dcr';

type RepoMock = {
  findByName: jest.Mock;
  create: jest.Mock;
  updateById: jest.Mock;
  existsPublishedByYear: jest.Mock;
  existsByName: jest.Mock;
};

const makeRepo = (overrides: Partial<RepoMock> = {}): RepoMock => ({
  findByName: jest.fn().mockResolvedValue(null),
  create: jest.fn().mockResolvedValue({}),
  updateById: jest.fn().mockResolvedValue({}),
  existsPublishedByYear: jest.fn().mockResolvedValue(false),
  existsByName: jest.fn().mockResolvedValue(false),
  ...overrides,
});

const makeApp = (repo: RepoMock): INestApplicationContext => {
  const logger = { log: jest.fn(), error: jest.fn() };
  return {
    get: (token: unknown) => {
      if (token === AppLogger) return logger;
      if (token === OpPlanTemplateRepository) return repo;
      throw new Error('unexpected token');
    },
  } as unknown as INestApplicationContext;
};

const run = (repo: RepoMock) =>
  DCR_20260717_SEED_DEFAULT_TEMPLATES.run(makeApp(repo));

describe('DCR 20260717-seed-default-templates', () => {
  it('backfills the Standard Template when its sections are empty', async () => {
    const repo = makeRepo({
      findByName: jest.fn().mockResolvedValue({ id: 'std-id', sections: [] }),
      // years already published → isolate the Standard-Template branch
      existsPublishedByYear: jest.fn().mockResolvedValue(true),
    });

    await run(repo);

    expect(repo.updateById).toHaveBeenCalledTimes(1);
    const [id, payload] = repo.updateById.mock.calls[0];
    expect(id).toBe('std-id');
    expect(payload.sections).toHaveLength(7);
    expect(payload.opPlanTitleFormat.length).toBeGreaterThan(0);
    // Backfill updates in place — never recreates.
    expect(repo.create).not.toHaveBeenCalled();
  });

  it('creates the Standard Template when it does not exist', async () => {
    const repo = makeRepo({
      findByName: jest.fn().mockResolvedValue(null),
      existsPublishedByYear: jest.fn().mockResolvedValue(true),
    });

    await run(repo);

    expect(repo.updateById).not.toHaveBeenCalled();
    expect(repo.create).toHaveBeenCalledTimes(1);
    const [payload] = repo.create.mock.calls[0];
    expect(payload).toMatchObject({
      name: 'Standard Template',
      status: EOpPlanTemplateStatus.UNPUBLISHED,
      year: null,
    });
    expect(payload.sections).toHaveLength(7);
  });

  it('leaves an already-populated Standard Template untouched', async () => {
    const repo = makeRepo({
      findByName: jest
        .fn()
        .mockResolvedValue({ id: 'std-id', sections: [{ uid: 'x' }] }),
      // years already published → isolate the Standard-Template branch
      existsPublishedByYear: jest.fn().mockResolvedValue(true),
    });

    await run(repo);

    expect(repo.updateById).not.toHaveBeenCalled();
    expect(repo.create).not.toHaveBeenCalled();
  });

  it('creates published templates for 2024, 2025 and 2026', async () => {
    const repo = makeRepo({
      // populated Standard Template → isolate the year-template branch
      findByName: jest
        .fn()
        .mockResolvedValue({ id: 'std-id', sections: [{ uid: 'x' }] }),
    });

    await run(repo);

    expect(repo.create).toHaveBeenCalledTimes(3);
    const created = repo.create.mock.calls.map(([arg]) => arg);
    expect(created.map((c) => c.name)).toEqual([
      'Template for 2024',
      'Template for 2025',
      'Template for 2026',
    ]);
    expect(created.map((c) => c.year)).toEqual([2024, 2025, 2026]);
    expect(
      created.every((c) => c.status === EOpPlanTemplateStatus.PUBLISHED),
    ).toBe(true);
    expect(created.every((c) => c.sections.length === 7)).toBe(true);
  });

  it('skips a year whose published template already exists', async () => {
    const repo = makeRepo({
      findByName: jest
        .fn()
        .mockResolvedValue({ id: 'std-id', sections: [{ uid: 'x' }] }),
      existsPublishedByYear: jest
        .fn()
        .mockImplementation((year: number) => Promise.resolve(year === 2024)),
    });

    await run(repo);

    const createdYears = repo.create.mock.calls.map(([arg]) => arg.year);
    expect(createdYears).toEqual([2025, 2026]);
  });

  it('skips a year whose name is already taken by an unpublished template', async () => {
    const repo = makeRepo({
      findByName: jest
        .fn()
        .mockResolvedValue({ id: 'std-id', sections: [{ uid: 'x' }] }),
      // no published template for any year, but "Template for 2025" name is taken
      existsPublishedByYear: jest.fn().mockResolvedValue(false),
      existsByName: jest
        .fn()
        .mockImplementation((name: string) =>
          Promise.resolve(name === 'Template for 2025'),
        ),
    });

    await run(repo);

    const createdYears = repo.create.mock.calls.map(([arg]) => arg.year);
    expect(createdYears).toEqual([2024, 2026]);
  });
});
