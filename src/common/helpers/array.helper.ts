import { IDepartmentByShortName } from '@common/interfaces/department.interface';
import { IDivisionByShortName } from '@common/interfaces/division.interface';
import { IClusterByShortName } from '@common/interfaces/cluster.interface';
import { ISubsidiaryByShortName } from '@common/interfaces/subsidiary.interface';

export const findManagementUnitByShortName = (
  entitiesArr:
    | IDepartmentByShortName[]
    | IDivisionByShortName[]
    | IClusterByShortName[]
    | ISubsidiaryByShortName[],
  shortName: string,
) => {
  return entitiesArr.find((dp) => dp.shortName === shortName);
};
