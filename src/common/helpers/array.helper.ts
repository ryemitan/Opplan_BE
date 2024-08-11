import { IDepartmentByShortName } from '@common/interfaces/department.interface';
import { IDivisionByShortName } from '@common/interfaces/division.interface';
import { IClusterByShortName } from '@common/interfaces/cluster.interface';

export const findManagementUnitByShortName = (
  entitiesArr:
    | IDepartmentByShortName[]
    | IDivisionByShortName[]
    | IClusterByShortName[],
  shortName: string,
) => {
  return entitiesArr.find((dp) => dp.shortName === shortName);
};
