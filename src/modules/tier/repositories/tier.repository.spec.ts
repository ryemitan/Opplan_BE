import { Test, TestingModule } from '@nestjs/testing';
import { getModelToken } from '@nestjs/sequelize';
import { Tier } from '@common/database/models/tier.model';
import { TierOrganizationalLevel } from '@common/database/models/tier-organizational-level.model';
import { AssessmentLevel } from '@common/database/models/assessment-level.model';
import { TierRepository } from '@modules/tier/repositories/tier.repository';

describe('TierRepository — list ordering (AOP-1234)', () => {
  let repository: TierRepository;
  const tierModel = { findAll: jest.fn().mockResolvedValue([]) };
  const tierOrgLevelModel = {};
  const assessmentLevelModel = {};

  beforeEach(async () => {
    const moduleRef: TestingModule = await Test.createTestingModule({
      providers: [
        TierRepository,
        { provide: getModelToken(Tier), useValue: tierModel },
        {
          provide: getModelToken(TierOrganizationalLevel),
          useValue: tierOrgLevelModel,
        },
        {
          provide: getModelToken(AssessmentLevel),
          useValue: assessmentLevelModel,
        },
      ],
    }).compile();
    repository = moduleRef.get<TierRepository>(TierRepository);
    tierModel.findAll.mockClear();
  });

  it('findAllWithRelations breaks createdAt ties on id so the order is total', async () => {
    await repository.findAllWithRelations();

    const [options] = tierModel.findAll.mock.calls[0];
    expect(options.order).toEqual([
      ['createdAt', 'DESC'],
      ['id', 'DESC'],
    ]);
  });

  it('findAllWithRelations keeps newest-first as the primary sort', async () => {
    await repository.findAllWithRelations();

    const [options] = tierModel.findAll.mock.calls[0];
    expect(options.order[0]).toEqual(['createdAt', 'DESC']);
  });
});
