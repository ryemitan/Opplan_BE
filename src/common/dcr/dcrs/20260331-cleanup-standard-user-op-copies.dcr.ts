import { INestApplicationContext } from '@nestjs/common';
import { AppLogger } from '@modules/app-logger/app-logger.service';
import { OperationPlanCopyRepository } from '@modules/operation-plan/repositories/operation-plan-copy.repository';
import { UserRoleRepository } from '@modules/user-role/user-role.repository';
import { ERole } from '@modules/user-role/enums/role.enum';

export const DCR_20260331_CLEANUP_STANDARD_USER_OP_COPIES = {
  key: '20260331-CLEANUP-STANDARD-USER-OP-COPIES',

  run: async (app: INestApplicationContext) => {
    const logger = app.get(AppLogger);

    try {
      logger.log(
        'DCR',
        'Running DCR: 20260331-CLEANUP-STANDARD-USER-OP-COPIES',
      );

      const operationPlanCopyRepository = app.get(OperationPlanCopyRepository);
      const userRoleRepository = app.get(UserRoleRepository);

      const allCopies = await operationPlanCopyRepository.findAll();

      const userIds = [...new Set(allCopies.map((copy) => copy.createdByUser))];

      logger.log(
        'DCR',
        `Found ${allCopies.length} copies from ${userIds.length} distinct users.`,
      );

      if (userIds.length === 0) {
        logger.log('DCR', 'No copies found, nothing to delete.');
        return;
      }

      const allUserRoles = await userRoleRepository.findAll(undefined, {
        userId: userIds,
      });

      const rolesByUserId = new Map<number, ERole[]>();
      for (const userRole of allUserRoles) {
        const existing = rolesByUserId.get(userRole.userId) ?? [];
        existing.push(userRole.role);
        rolesByUserId.set(userRole.userId, existing);
      }

      const standardOnlyUserIds = new Set<number>(
        userIds.filter((userId) => {
          const roles = rolesByUserId.get(userId) ?? [];
          return roles.length === 1 && roles[0] === ERole.STANDARD_USER;
        }),
      );

      logger.log(
        'DCR',
        `Users with only STANDARD_USER role: ${standardOnlyUserIds.size}`,
      );

      const copiesToDelete = allCopies.filter((copy) =>
        standardOnlyUserIds.has(copy.createdByUser),
      );

      logger.log('DCR', `Copies to delete: ${copiesToDelete.length}`);

      for (const copy of copiesToDelete) {
        const id =
          typeof copy._id === 'string' ? copy._id : copy._id.toString();
        await operationPlanCopyRepository.delete(id);
      }

      logger.log(
        'DCR',
        `20260331-CLEANUP-STANDARD-USER-OP-COPIES completed. Deleted ${copiesToDelete.length} copies.`,
      );
    } catch (error) {
      logger.error(
        'DCR',
        'Error while running DCR: 20260331-CLEANUP-STANDARD-USER-OP-COPIES',
      );
      logger.error('DCR', (error as Error).message);
      throw error;
    }
  },
};
