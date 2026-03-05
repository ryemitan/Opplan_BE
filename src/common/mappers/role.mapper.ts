import { ERole, EUserRoleCsv } from '@modules/user-role/enums/role.enum';

export const mapUserRoleFromCSV = (
  role: EUserRoleCsv | ERole.STANDARD_USER,
) => {
  switch (role) {
    case EUserRoleCsv.DEPARTMENT_ADMINISTRATOR:
      return ERole.DEPARTMENT_ADMINISTRATOR;
    case EUserRoleCsv.DIVISION_ADMINISTRATOR:
      return ERole.DIVISION_ADMINISTRATOR;
    case EUserRoleCsv.PLATFORM_ADMINISTRATOR:
      return ERole.PLATFORM_ADMINISTRATOR;
    case EUserRoleCsv.SUBSIDIARY_ADMINISTRATOR:
      return ERole.SUBSIDIARY_ADMINISTRATOR;
    default:
      return role;
  }
};
