\echo :confirm
\set ON_ERROR_STOP on

BEGIN;

-- Fail fast on locks/long queries instead of hanging
SET lock_timeout = '10s';
SET statement_timeout = '5min';
SET client_min_messages = warning;
SET LOCAL my.expected_db = :'expected_db';
SET LOCAL my.confirm     = :'confirm';

DO $$
DECLARE
  v_expected_db text := current_setting('my.expected_db', true);
  v_confirm     text := current_setting('my.confirm', true);
BEGIN
  IF current_database() <> v_expected_db THEN
    RAISE EXCEPTION 'Refusing to run: connected to %, expected %',
      current_database(), v_expected_db;
  END IF;
  IF v_confirm IS DISTINCT FROM 'YES_I_UNDERSTAND' THEN
    RAISE EXCEPTION 'Refusing to run: missing -v confirm=YES_I_UNDERSTAND';
  END IF;
END$$;

TRUNCATE
  public.work_entities_to_operation_plans,
  public.work_entity_step_info,
  public.work_entity_step,
  public.work_entity,
  public.measure_to_operation_plan,
  public.measure,
  public.objectives_to_operation_plans,
  public.objectives_to_departments,
  public.objectives_to_divisions,
  public.objectives_edges,
  public.objective,
  public.review_feedback_response,
  public.review_feedback,
  public.operational_plan_review,
  public.op_attachment,
  public.activity_duplication_group,
  public.activity_duplicate
RESTART IDENTITY CASCADE;

COMMIT;