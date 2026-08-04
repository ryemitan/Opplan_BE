import { Test, TestingModule } from '@nestjs/testing';
import { getModelToken } from '@nestjs/sequelize';
import { DepartmentRepository } from './department.repository';
import { Department } from '../../common/database/models/department.model';

/**
 * Guards the AOP-4875 archived-filtering on the division→child-department
 * resolution used by CASL grants, tier-scope and other live-scope callers.
 * The filter is a no-op on data without archived rows, so without this test a
 * regression (dropping `isArchived: false`) would pass the rest of the suite
 * while silently re-opening the live-scope leak.
 */
describe('DepartmentRepository — archived filtering (AOP-4875)', () => {
  let repository: DepartmentRepository;
  const departmentModel = { findAll: jest.fn().mockResolvedValue([]) };

  beforeEach(async () => {
    const moduleRef: TestingModule = await Test.createTestingModule({
      providers: [
        DepartmentRepository,
        { provide: getModelToken(Department), useValue: departmentModel },
      ],
    }).compile();
    repository = moduleRef.get<DepartmentRepository>(DepartmentRepository);
    departmentModel.findAll.mockClear();
  });

  it('findAllByDivisionIdsArr excludes archived departments from live scope', async () => {
    await repository.findAllByDivisionIdsArr([1, 2]);

    const [{ where }] = departmentModel.findAll.mock.calls[0];
    expect(where.isArchived).toBe(false);
  });
});
