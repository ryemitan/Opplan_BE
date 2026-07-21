import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { ESectionContentType } from '@common/enums/operation-plan.enum';

@Schema({ _id: false })
export class Content {
  @Prop({ required: false, type: String })
  uid?: string;

  @Prop({ required: true, enum: ESectionContentType })
  type: ESectionContentType;

  @Prop({ type: Object, required: true })
  value: object;

  /**
   * Whether this content item (Subsection / Text Area) is mandatory — stamped
   * from the template element's `required` flag at materialization (AOP-6708).
   * Absent on legacy plans and non-required items → treated as not-required.
   */
  @Prop({ type: Boolean, required: false })
  required?: boolean;
}

export const ContentSchema = SchemaFactory.createForClass(Content);
