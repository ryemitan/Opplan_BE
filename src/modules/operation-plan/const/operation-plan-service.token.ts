/**
 * Injection token used by modules that need OperationPlanService at
 * runtime but cannot import OperationPlanModule directly without
 * triggering a circular module dependency (e.g. UserModule).
 *
 * The token is resolved lazily via `ModuleRef.get(..., { strict: false })`,
 * which lets us reach the singleton OperationPlanService instance without
 * participating in the import graph.
 */
export const OPERATION_PLAN_SERVICE_TOKEN = 'OPERATION_PLAN_SERVICE_TOKEN';
