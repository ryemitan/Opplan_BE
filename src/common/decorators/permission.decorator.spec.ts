import { ExecutionContext } from '@nestjs/common';
import { CheckPermissionGuard } from './permission.decorator';
import { EPermissionAction } from '../enums/permission-action.enum';
import { ObjectivePermissionEntity } from '../permissions/entities';

/**
 * AOP-1234 follow-up bug — HoD/MD got 403 retiring their own objectives.
 *
 * The guard builds the CASL subject per action. Its `UPDATE` branch reads the
 * target `tierId` from `request.body`, which is correct for `PUT /v1/objective/:id`
 * (the payload names the rung being moved to) but fatal for `POST :id/retire` and
 * `POST :id/reactivate` — those send no body, so `tierId` arrived `undefined` and
 * every grant carrying a `tierId` condition could never match.
 *
 * These tests pin the subject SHAPE, which is the part that broke. The grants
 * themselves are covered in `caslAbilityFactory.spec.ts`.
 */
describe('CheckPermissionGuard — objective subject construction', () => {
  /** Captures the subject the guard hands to CASL. */
  const makeGuard = (canReturns = true) => {
    const seen: { action?: string; subject?: any } = {};
    const ability = {
      can: jest.fn((action: string, subject: any) => {
        seen.action = action;
        seen.subject = subject;
        return canReturns;
      }),
    };
    const guard = new CheckPermissionGuard({
      defineAbility: jest.fn().mockResolvedValue(ability),
    } as any);
    return { guard, ability, seen };
  };

  const context = (
    action: EPermissionAction,
    request: Record<string, any>,
  ): ExecutionContext => {
    const handler = () => undefined;
    Reflect.defineMetadata(
      'check_permission',
      { action, entity: ObjectivePermissionEntity },
      handler,
    );
    return {
      switchToHttp: () => ({ getRequest: () => request }),
      getHandler: () => handler,
    } as unknown as ExecutionContext;
  };

  /** A bodyless POST, exactly as Nest presents it for retire/reactivate. */
  const bodylessRequest = (id: string) => ({
    user: { roles: [] },
    params: { id },
    body: {},
  });

  const RETIREMENT_ACTIONS = [
    EPermissionAction.RETIRE_OBJECTIVE,
    EPermissionAction.REACTIVATE_OBJECTIVE,
  ];

  it.each(RETIREMENT_ACTIONS)(
    'builds the %s subject from the route param, not the body',
    async (action) => {
      const { guard, seen } = makeGuard();

      await guard.canActivate(context(action, bodylessRequest('42')));

      expect(seen.action).toBe(action);
      expect(seen.subject).toBeInstanceOf(ObjectivePermissionEntity);
      expect(seen.subject.objectiveIds).toBe(42);
      // The regression guard: a `tierId` on the subject would reintroduce the
      // bug, because a bodyless request can never supply one.
      expect(seen.subject.tierId).toBeUndefined();
    },
  );

  it.each(RETIREMENT_ACTIONS)(
    'admits a bodyless %s when the ability allows the objective',
    async (action) => {
      const { guard } = makeGuard(true);

      await expect(
        guard.canActivate(context(action, bodylessRequest('7'))),
      ).resolves.toBe(true);
    },
  );

  it.each(RETIREMENT_ACTIONS)(
    'denies %s when the objective is outside the ability scope',
    async (action) => {
      const { guard } = makeGuard(false);

      await expect(
        guard.canActivate(context(action, bodylessRequest('7'))),
      ).resolves.toBe(false);
    },
  );

  it('ignores a stray tierId in the body for the retirement actions', async () => {
    // A client could send one; it must not become part of the authorisation
    // decision, or behaviour would differ between callers.
    const { guard, seen } = makeGuard();

    await guard.canActivate(
      context(EPermissionAction.RETIRE_OBJECTIVE, {
        user: { roles: [] },
        params: { id: '9' },
        body: { tierId: 6 },
      }),
    );

    expect(seen.subject.tierId).toBeUndefined();
    expect(seen.subject.objectiveIds).toBe(9);
  });

  it('still reads tierId from the body for UPDATE', async () => {
    // The counterpart invariant: UPDATE must keep checking the target rung, so
    // the fix must not have widened it.
    const { guard, seen } = makeGuard();

    await guard.canActivate(
      context(EPermissionAction.UPDATE, {
        user: { roles: [] },
        params: { id: '3' },
        body: { tierId: 7 },
      }),
    );

    expect(seen.subject.tierId).toBe(7);
    expect(seen.subject.objectiveIds).toBe(3);
  });

  it('builds the DELETE subject the same way as the retirement actions', async () => {
    // DELETE was the working precedent the fix copied; pinned so the three
    // bodyless actions cannot drift apart.
    const { guard, seen } = makeGuard();

    await guard.canActivate(
      context(EPermissionAction.DELETE, bodylessRequest('11')),
    );

    expect(seen.subject.objectiveIds).toBe(11);
    expect(seen.subject.tierId).toBeUndefined();
  });
});
