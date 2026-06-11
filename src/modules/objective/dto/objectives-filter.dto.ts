import { GetObjectiveListDto } from '@modules/objective/dto/get.objective.list.dto';

export class ObjectivesFilterDto extends GetObjectiveListDto {
  divisionIds?: number[];
  departmentIds?: number[];
  isPersonalAssistant?: boolean;
  childDepartmentIds?: number[];
  assessmentLevelId?: number;
  /** When true, always filters to active (non-retired) objectives regardless of retirementStatus. */
  onlyActiveRetirementStatus?: boolean;
  /** When set, restricts results to this explicit set of objective IDs (overrides division/department filter). */
  specificObjectiveIds?: number[];
}
