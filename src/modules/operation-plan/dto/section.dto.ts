import { ContentDto } from '@modules/operation-plan/dto/content.dto';
import { TableDto } from '@modules/operation-plan/dto/table.dto';
import { Unit } from '@common/database/schemas/unit.schema';
import { Activity } from '@common/database/schemas/activity.schema';
import { Programme } from '@common/database/schemas/programme.schema';
import { Initiative } from '@common/database/schemas/initiative.schema';
import { Department } from '@common/database/schemas/department.schema';
import { StrategicObjective } from '@common/database/schemas/strategic.objective.schema';
import { Project } from '@common/database/schemas/project.schema';

export class SectionDto {
  title: string;
  content?: ContentDto;
  table: TableDto;
  entities:
    | null
    | []
    | Unit[]
    | Activity[]
    | Project[]
    | Programme[]
    | Initiative[]
    | Department[];
  objectives: StrategicObjective[];
}
