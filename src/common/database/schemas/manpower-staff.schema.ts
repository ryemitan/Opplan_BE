import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import {
  ManpowerJobTitle,
  ManpowerJobTitleSchema,
} from '@common/database/schemas/manpower-job-title.schema';

@Schema({ _id: false })
export class ManpowerStaff {
  @Prop({ required: true, type: ManpowerJobTitleSchema })
  jobTitle: ManpowerJobTitle;

  @Prop({ required: true })
  quantity: number;

  @Prop({ required: true })
  isConsultant: boolean;
}

export const ManpowerStaffSchema = SchemaFactory.createForClass(ManpowerStaff);
