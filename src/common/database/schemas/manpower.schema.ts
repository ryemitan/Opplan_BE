import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import {
  ManpowerUnit,
  ManpowerUnitSchema,
} from '@common/database/schemas/manpower-unit.schema';
import {
  ManpowerStaff,
  ManpowerStaffSchema,
} from '@common/database/schemas/manpower-staff.schema';
import { Types } from 'mongoose';

@Schema({ _id: false })
export class Manpower {
  @Prop({ required: false, type: String })
  uid?: string;

  @Prop({ required: true, type: ManpowerUnitSchema })
  unit: ManpowerUnit;

  @Prop({ required: true, type: [ManpowerStaffSchema] })
  currentStaff: Types.Array<ManpowerStaff>;

  @Prop({ required: true, type: [ManpowerStaffSchema] })
  requiredStaff: Types.Array<ManpowerStaff>;
}

export const ManpowerSchema = SchemaFactory.createForClass(Manpower);
