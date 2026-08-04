import { Test } from '@nestjs/testing';
import { Op } from 'sequelize';
import { UserRoleService } from './user-role.service';
import { UserRoleRepository } from './user-role.repository';
import { RoleAssignmentRepository } from '@modules/role-assignment/role-assignment.repository';
import { ERole } from '@modules/user-role/enums/role.enum';
import { EUserAssignment } from '@modules/user/enums/user-assignment.enum';

const mockUserRoleRepository = () => ({
  findAll: jest.fn(),
  delete: jest.fn(),
});

const mockRoleAssignmentRepository = () => ({
  delete: jest.fn(),
});

describe('UserRoleService', () => {
  let service: UserRoleService;
  let userRoleRepository: Record<string, jest.Mock>;
  let roleAssignmentRepository: Record<string, jest.Mock>;

  beforeEach(async () => {
    const module = await Test.createTestingModule({
      providers: [
        UserRoleService,
        { provide: UserRoleRepository, useFactory: mockUserRoleRepository },
        {
          provide: RoleAssignmentRepository,
          useFactory: mockRoleAssignmentRepository,
        },
      ],
    }).compile();

    service = module.get(UserRoleService);
    userRoleRepository = module.get(UserRoleRepository);
    roleAssignmentRepository = module.get(RoleAssignmentRepository);
  });

  describe('removeRoleAssignment', () => {
    it('deletes the whole user_role when the entity assignment is its only one', async () => {
      userRoleRepository.findAll
        .mockResolvedValueOnce([{ id: 30, userId: 1 }])
        .mockResolvedValueOnce([
          {
            id: 30,
            userId: 1,
            roleAssignments: [
              { id: 11, entityId: 5, entityType: EUserAssignment.DIVISION },
            ],
          },
        ]);

      await service.removeRoleAssignment(
        5,
        EUserAssignment.DIVISION,
        ERole.MANAGING_DIRECTOR,
      );

      expect(userRoleRepository.delete).toHaveBeenCalledWith({
        where: { id: { [Op.in]: [30] } },
        transaction: undefined,
      });
      expect(roleAssignmentRepository.delete).not.toHaveBeenCalled();
    });

    it('removes only the assignment matching BOTH entityId and entityType on an id collision', async () => {
      // AOP-4875 conversion regression: department id 5 (just created by the
      // conversion) collides numerically with source division id 5. The
      // division-typed assignment must be the one removed — not the fresh
      // department-typed one.
      userRoleRepository.findAll
        .mockResolvedValueOnce([{ id: 30, userId: 1 }])
        .mockResolvedValueOnce([
          {
            id: 30,
            userId: 1,
            roleAssignments: [
              // Deliberately first, to catch a bare entityId `find()`.
              { id: 11, entityId: 5, entityType: EUserAssignment.DEPARTMENT },
              { id: 12, entityId: 5, entityType: EUserAssignment.DIVISION },
            ],
          },
        ]);

      await service.removeRoleAssignment(
        5,
        EUserAssignment.DIVISION,
        ERole.STANDARD_USER,
      );

      expect(roleAssignmentRepository.delete).toHaveBeenCalledWith({
        where: { id: { [Op.in]: [12] } },
        transaction: undefined,
      });
      expect(userRoleRepository.delete).not.toHaveBeenCalled();
    });
  });
});
