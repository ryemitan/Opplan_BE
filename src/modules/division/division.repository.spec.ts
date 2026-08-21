import { Test, TestingModule } from '@nestjs/testing';
import { getModelToken } from '@nestjs/sequelize';
import { Sequelize } from 'sequelize-typescript';
import { DivisionRepository } from './division.repository';
import { Division } from '../../common/database/models/division.model';

/**
 * Guards the AOP-4875 archived-filtering on the division→child-department
 * resolution (raw SQL) used by tier-scope and CASL grants. No-op on data
 * without archived rows, so this pins the filter against a silent regression.
 */
describe('DivisionRepository — archived filtering (AOP-4875)', () => {
  let repository: DivisionRepository;
  const divisionModel = {
    findAll: jest.fn().mockResolvedValue([]),
    findOne: jest.fn().mockResolvedValue(null),
    findByPk: jest.fn().mockResolvedValue(null),
  };
  const sequelize = { query: jest.fn().mockResolvedValue([]) };

  beforeEach(async () => {
    const moduleRef: TestingModule = await Test.createTestingModule({
      providers: [
        DivisionRepository,
        { provide: getModelToken(Division), useValue: divisionModel },
        { provide: Sequelize, useValue: sequelize },
      ],
    }).compile();
    repository = moduleRef.get<DivisionRepository>(DivisionRepository);
    sequelize.query.mockClear();
    divisionModel.findOne.mockClear();
    divisionModel.findByPk.mockClear();
  });

  it('findAllDepartmentIdsForDivisions excludes archived departments from live scope', async () => {
    await repository.findAllDepartmentIdsForDivisions([1, 2]);

    const [sql] = sequelize.query.mock.calls[0];
    expect(sql).toContain('"isArchived" = false');
  });

  it('getHasAnOpPlanColumn excludes archived departments from the division VIEW resolver', async () => {
    // Regression for the AOP-6849 live-run leak: this is the MD/Division-admin
    // VIEW path (roleGroupTwoPermissions), and its `departments` include was
    // unfiltered, so archived children leaked back into live scope.
    await repository.getHasAnOpPlanColumn(1);

    const [options] = divisionModel.findOne.mock.calls[0];
    const departmentsInclude = options.include.find(
      (inc: { as: string }) => inc.as === 'departments',
    );
    expect(departmentsInclude.where).toEqual({ isArchived: false });
    expect(departmentsInclude.required).toBe(false);
  });
});

/**
 * AOP-6910 — the predecessor of an *upgraded* division is reached by the REVERSE
 * link: `department.convertedToDivisionId`. The first implementation read
 * `division.convertedToDepartmentId` (the *demotion's* column), which is always
 * NULL for an upgrade successor — silently disabling AC 10.a.vi and AC 13 in
 * production while every mocked test passed. This pins the direction.
 */
describe('DivisionRepository.isConvertedFromDepartmentById (AOP-6910)', () => {
  let repository: DivisionRepository;
  const divisionModel = { findByPk: jest.fn() };
  const sequelize = { query: jest.fn() };

  beforeEach(async () => {
    const moduleRef: TestingModule = await Test.createTestingModule({
      providers: [
        DivisionRepository,
        { provide: getModelToken(Division), useValue: divisionModel },
        { provide: Sequelize, useValue: sequelize },
      ],
    }).compile();
    repository = moduleRef.get<DivisionRepository>(DivisionRepository);
    divisionModel.findByPk.mockClear();
  });

  it('queries the predecessor via the convertedFromDepartment association', async () => {
    divisionModel.findByPk.mockResolvedValue({ id: 5 });

    await repository.isConvertedFromDepartmentById(5);

    const [id, options] = divisionModel.findByPk.mock.calls[0];
    expect(id).toBe(5);
    const include = options.include[0];
    expect(include.as).toBe('convertedFromDepartment');
    // INNER JOIN — absence of a predecessor must yield no row at all.
    expect(include.required).toBe(true);
    // The demotion's column must never be the source of truth here.
    expect(JSON.stringify(options)).not.toContain('convertedToDepartment');
  });

  it('reports true when a predecessor department exists', async () => {
    divisionModel.findByPk.mockResolvedValue({ id: 5 });

    await expect(repository.isConvertedFromDepartmentById(5)).resolves.toBe(
      true,
    );
  });

  it('reports false for a manually created division', async () => {
    divisionModel.findByPk.mockResolvedValue(null);

    await expect(repository.isConvertedFromDepartmentById(5)).resolves.toBe(
      false,
    );
  });
});
