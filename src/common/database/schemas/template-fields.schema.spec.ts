import mongoose from 'mongoose';
import { SectionSchema } from './section.schema';
import { OperationPlanSchema } from './operation-plan.schema';
import { OperationalPlanCopySchema } from './operation-plan-copy.schema';
import { OperationalPlanVersionSchema } from './operation-plan-version.schema';

/**
 * P1 contract: the additive template-prerequisite fields exist, default to
 * `null` (so pre-template plans are unaffected), and accept values. Keeps the
 * schema honest without needing a DB connection — models are built in-memory.
 */
describe('Template prerequisite schema fields (P1)', () => {
  const SectionModel = mongoose.model('P1Section', SectionSchema);
  const OperationPlanModel = mongoose.model(
    'P1OperationPlan',
    OperationPlanSchema,
  );
  const OperationPlanCopyModel = mongoose.model(
    'P1OpPlanCopy',
    OperationalPlanCopySchema,
  );
  const OperationPlanVersionModel = mongoose.model(
    'P1OpPlanVersion',
    OperationalPlanVersionSchema,
  );

  describe('Section', () => {
    it('defaults uid / order / templateSectionUid to null', () => {
      const section = new SectionModel({ title: 'Overview' });

      expect(section.uid).toBeNull();
      expect(section.order).toBeNull();
      expect(section.templateSectionUid).toBeNull();
    });

    it('accepts values for the new fields', () => {
      const section = new SectionModel({
        title: 'Budget',
        uid: 'sec-uid-1',
        order: 3,
        templateSectionUid: 'tmpl-sec-uid-1',
      });

      expect(section.uid).toBe('sec-uid-1');
      expect(section.order).toBe(3);
      expect(section.templateSectionUid).toBe('tmpl-sec-uid-1');
    });

    // AOP-6977: the marker only works if it survives storage — a field missing
    // from the strict schema is dropped on write, which is precisely the
    // "reads as legacy" failure it exists to prevent.
    it('defaults workProgramsConfigurable to null and accepts true', () => {
      expect(new SectionModel({ title: 'WP' }).workProgramsConfigurable).toBe(
        null,
      );
      expect(
        new SectionModel({ title: 'WP', workProgramsConfigurable: true })
          .workProgramsConfigurable,
      ).toBe(true);
    });
  });

  describe('templateId', () => {
    it('defaults to null on OperationPlan, copy, and version', () => {
      expect(new OperationPlanModel({}).templateId).toBeNull();
      expect(new OperationPlanCopyModel({}).templateId).toBeNull();
      expect(new OperationPlanVersionModel({}).templateId).toBeNull();
    });

    it('accepts a value on OperationPlan', () => {
      const plan = new OperationPlanModel({ templateId: 'tmpl-1' });

      expect(plan.templateId).toBe('tmpl-1');
    });

    it('is indexed on OperationPlan (for "plans created from template X" queries)', () => {
      const hasTemplateIdIndex = OperationPlanSchema.indexes().some(
        ([fields]) =>
          Object.prototype.hasOwnProperty.call(fields, 'templateId'),
      );

      expect(hasTemplateIdIndex).toBe(true);
    });
  });
});
