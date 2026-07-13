/**
 * The first planning year templates apply to. Years 2024–2026 are the
 * hardcoded/default-template era (never offered for publishing); real
 * admin-authored templates start at 2027 (AOP-567 AC 5.2).
 */
export const FIRST_TEMPLATE_YEAR = 2027;

/**
 * How many future years the publish dialog offers, counting from the current
 * year (inclusive). Per AOP-567: up to 50 years ahead — e.g. in 2026 the
 * furthest selectable year is 2076.
 */
export const PUBLISH_YEAR_HORIZON = 50;
