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
