import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';

@Schema({ _id: false })
class Capital {
  @Prop({ required: false, type: String })
  uid?: string;

  @Prop({
    required: false,
    type: Number,
  })
  vehicle?: number;

  @Prop({
    required: false,
    type: Number,
  })
  it?: number;

  @Prop({
    required: false,
    type: Number,
  })
  equipment?: number;

  @Prop({
    required: false,
    type: Number,
  })
  software?: number;
}

const CapitalSchema = SchemaFactory.createForClass(Capital);

@Schema({ _id: false })
class Operating {
  @Prop({ required: false, type: String })
  uid?: string;

  @Prop({
    required: false,
    type: Number,
  })
  salaries?: number;

  @Prop({
    required: false,
    type: Number,
  })
  pension?: number;

  @Prop({
    required: false,
    type: Number,
  })
  education?: number;

  @Prop({
    required: false,
    type: Number,
  })
  insurance?: number;

  @Prop({
    required: false,
    type: Number,
  })
  recruitment?: number;

  @Prop({
    required: false,
    type: Number,
  })
  housing?: number;

  @Prop({
    required: false,
    type: Number,
  })
  leave?: number;

  @Prop({
    required: false,
    type: Number,
  })
  staff?: number;

  @Prop({
    required: false,
    type: Number,
  })
  other?: number;
}

const OperatingSchema = SchemaFactory.createForClass(Operating);

@Schema({ _id: false })
class ServiceFee {
  @Prop({ required: false, type: String })
  uid?: string;

  @Prop({
    required: false,
    type: Number,
  })
  subscription?: number;

  @Prop({
    required: false,
    type: Number,
  })
  audit?: number;

  @Prop({
    required: false,
    type: Number,
  })
  itMaintenance?: number;

  @Prop({
    required: false,
    type: Number,
  })
  itSoftware?: number;

  @Prop({
    required: false,
    type: Number,
  })
  translation?: number;

  @Prop({
    required: false,
    type: Number,
  })
  legal?: number;

  @Prop({
    required: false,
    type: Number,
  })
  launching?: number;

  @Prop({
    required: false,
    type: Number,
  })
  consulting?: number;
}

const ServiceFeeSchema = SchemaFactory.createForClass(ServiceFee);

@Schema({ _id: false })
class General {
  @Prop({ required: false, type: String })
  uid?: string;

  @Prop({
    required: false,
    type: Number,
  })
  office?: number;

  @Prop({
    required: false,
    type: Number,
  })
  books?: number;

  @Prop({
    required: false,
    type: Number,
  })
  printing?: number;

  @Prop({
    required: false,
    type: Number,
  })
  contingencies?: number;

  @Prop({
    required: false,
    type: Number,
  })
  other?: number;

  @Prop({
    required: false,
    type: Number,
  })
  transportation?: number;
}

const GeneralSchema = SchemaFactory.createForClass(General);

@Schema({ _id: false })
class Travel {
  @Prop({ required: false, type: String })
  uid?: string;

  @Prop({
    required: false,
    type: Number,
  })
  conferences?: number;

  @Prop({
    required: false,
    type: Number,
  })
  business?: number;

  @Prop({
    required: false,
    type: Number,
  })
  forums?: number;
}

const TravelSchema = SchemaFactory.createForClass(Travel);

@Schema({ _id: false })
export class BudgetExpenditure {
  @Prop({ required: false, type: String })
  uid?: string;

  @Prop({
    required: false,
    type: CapitalSchema,
  })
  capital?: Capital;

  @Prop({
    required: false,
    type: OperatingSchema,
  })
  operating?: Operating;

  @Prop({
    required: false,
    type: ServiceFeeSchema,
  })
  serviceFee?: ServiceFee;

  @Prop({
    required: false,
    type: GeneralSchema,
  })
  general?: General;

  @Prop({
    required: false,
    type: TravelSchema,
  })
  travel?: Travel;
}

export const BudgetExpenditureSchema =
  SchemaFactory.createForClass(BudgetExpenditure);
