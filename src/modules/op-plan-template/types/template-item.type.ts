import { ETemplateItemType } from '@modules/op-plan-template/enums/template-item-type.enum';
import { TitleFormat } from '@modules/op-plan-template/types/title-format.type';

/**
 * A Subsection Name content element configured on a template section.
 * `label` is the admin-entered subsection name (optional: may be omitted or
 * empty while the template is a draft; publish-time validation enforces
 * completeness). `predefinedText` reuses the title-format value object
 * (ordered plain-text and/or variable-token segments) and may be empty.
 * `order` is 1-based and contiguous within the owning section's `items[]`.
 */
export type SubsectionItem = {
  uid: string;
  type: ETemplateItemType.SUBSECTION;
  order: number;
  label?: string;
  required: boolean;
  predefinedText: TitleFormat;
};

/**
 * A Text Area content element configured on a template section. Instantiates
 * into the plan-side `description` rich-text content. `label` is required and
 * non-empty (enforced at save time, unlike the draft-empty Subsection label).
 * `predefinedText` is plain text only — no variable tokens; `''` = none.
 */
export type DescriptionItem = {
  uid: string;
  type: ETemplateItemType.DESCRIPTION;
  order: number;
  label: string;
  required: boolean;
  predefinedText: string;
};

/**
 * Discriminated union of template content elements, keyed by `type`. Future
 * element tickets (Budget, Manpower, OP Plan Elements, Key Processes, Work
 * Programmes, free fields) extend this union with their own members.
 */
export type TemplateItem = SubsectionItem | DescriptionItem;
