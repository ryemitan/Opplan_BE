import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';

@Schema({ _id: false })
export class ApprovedForUser {
  @Prop({
    required: true,
    type: Number,
  })
  id: number;

  @Prop({
    required: true,
    type: String,
  })
  firstName: string;

  @Prop({
    required: true,
    type: String,
  })
  lastName: string;
}

export const ApprovedForUserSchema =
  SchemaFactory.createForClass(ApprovedForUser);

@Schema({ _id: false })
export class ApprovedByUser {
  @Prop({
    required: true,
    type: Number,
  })
  id: number;

  @Prop({
    required: true,
    type: String,
  })
  firstName: string;

  @Prop({
    required: true,
    type: String,
  })
  lastName: string;

  @Prop({
    required: false,
    type: ApprovedForUserSchema,
  })
  approvedFor?: ApprovedForUser;
}

export const ApprovedByUserSchema =
  SchemaFactory.createForClass(ApprovedByUser);
