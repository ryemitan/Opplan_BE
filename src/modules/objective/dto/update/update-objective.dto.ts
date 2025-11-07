import { CreateObjectiveDto } from '@modules/objective/dto/create/create-objective.dto';
import { IUpdateObjectiveParams } from '@modules/objective/interfaces/manipulate-objective.interface';

export class UpdateObjectiveDto
  extends CreateObjectiveDto
  implements IUpdateObjectiveParams {}
