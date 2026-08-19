import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { GeneratePdfDto } from './generate-pdf.dto';
import { EPdfType } from '../enums/pdf-type.enum';

/**
 * The `type` whitelist is what the frontend's Download PDF hangs on: a value the
 * enum does not carry is a 400, the generation never starts and the button stays
 * disabled with no error to show (AOP-6994). These pin the accepted set.
 */
describe('GeneratePdfDto', () => {
  const validate$ = (payload: Record<string, unknown>) =>
    validate(plainToInstance(GeneratePdfDto, payload));

  const opPlanPayload = (type: string) => ({
    documentId: '507f1f77bcf86cd799439011',
    filename: 'Department Plan of Ultramar for 2035',
    type,
  });

  it('accepts a plan built from a template', async () => {
    const errors = await validate$(
      opPlanPayload(EPdfType.OPERATIONAL_PLAN_FROM_TEMPLATE),
    );

    expect(errors).toEqual([]);
  });

  it.each([
    EPdfType.OPERATIONAL_PLAN,
    EPdfType.OPERATIONAL_PLAN_VERSION,
    EPdfType.SUBSIDIARY_OPERATIONAL_PLAN,
    EPdfType.SUBSIDIARY_OPERATIONAL_PLAN_VERSION,
  ])('keeps accepting %s', async (type) => {
    expect(await validate$(opPlanPayload(type))).toEqual([]);
  });

  it('rejects a type the renderer has no layout for', async () => {
    const errors = await validate$(opPlanPayload('operational_plan_draft'));

    expect(errors).toHaveLength(1);
    expect(errors[0].property).toBe('type');
  });
});
