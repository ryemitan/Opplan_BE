/**
 * The year an OP Plan Template preview materializes for — what the
 * `CURRENT_YEAR` / `FUTURE_YEAR` title tokens resolve against.
 *
 * A published template carries the year it was published for. An unpublished
 * one carries none, so the preview has to sample a year, and it samples the one
 * such a template would realistically be published for: next year (AOP-6995).
 * It used to sample the current year, which reads as a stale example precisely
 * when a template is being drafted — during one cycle, for the next one.
 *
 * This is the one place the rule lives. It is surfaced to clients as
 * `previewYear` on the template details response, so the frontend renders the
 * decision rather than repeating it, and it also drives
 * `GET /op-plan-templates/:id/preview`.
 *
 * `now` is injectable so the rule can be tested without pinning a real year.
 */
export const templatePreviewYear = (
  publishedYear: number | null | undefined,
  now: Date = new Date(),
): number => publishedYear ?? now.getFullYear() + 1;
