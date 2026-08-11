/**
 * The Active/Retired tab filter on the Tier management list (AOP-1234). Maps to
 * `tier.isRetired` (`active` → false, `retired` → true).
 */
export enum ETierStatus {
  ACTIVE = 'active',
  RETIRED = 'retired',
}
