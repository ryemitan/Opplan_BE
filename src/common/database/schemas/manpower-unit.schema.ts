import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import {
  ManpowerAssociation,
  ManpowerAssociationSchema,
} from '@common/database/schemas/manpower-association.schema';

@Schema({ _id: false })
export class ManpowerUnit {
  @Prop({ required: true })
  id: number;

  @Prop({ required: true })
  shortName: string;

  @Prop({ required: true })
  fullName: string;

  @Prop({ required: true, type: ManpowerAssociationSchema })
  association: ManpowerAssociation;
}

export const ManpowerUnitSchema = SchemaFactory.createForClass(ManpowerUnit);
