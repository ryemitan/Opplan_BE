import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';

@Schema({ _id: false })
export class ManpowerAssociation {
  @Prop({ required: true })
  id: number;

  @Prop({ required: true })
  shortName: string;
}

export const ManpowerAssociationSchema =
  SchemaFactory.createForClass(ManpowerAssociation);
