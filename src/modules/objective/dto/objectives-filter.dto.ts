import { GetObjectiveListDto } from '@modules/objective/dto/get.objective.list.dto';

export class ObjectivesFilterDto extends GetObjectiveListDto {
  divisionIds?: number[];
  departmentIds?: number[];
  isPersonalAssistant?: boolean;
  childDepartmentIds?: number[];
}
