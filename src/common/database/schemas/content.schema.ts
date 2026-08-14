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
   * The admin-entered label of the Text Area element this entry was created
   * from (AOP-6968) — the heading the OP builder renders above the editor.
   * Stamped at materialization and omitted when the admin left it blank, in
   * which case the builder renders no heading at all. Never set on Subsection
   * or Add Field entries: a subsection's heading is its own `value`.
   */
  @Prop({ type: String, required: false })
  label?: string;

  /**
   * Whether this content item (Subsection / Text Area) is mandatory — stamped
   * from the template element's `required` flag at materialization (AOP-6708).
   * Absent on legacy plans and non-required items → treated as not-required.
   */
  @Prop({ type: Boolean, required: false })
  required?: boolean;
}

export const ContentSchema = SchemaFactory.createForClass(Content);
