/**
 * Typed feature flags for SBL News.
 *
 * Social surfaces (Friends / DM Drawer, Top Users leaderboard rail,
 * Send-to-Friend menu, and profile friend requests) are disabled by default
 * at pre-launch to eliminate empty-room friction while preserving all
 * database triggers, Aura calculations, and UI components for opt-in enablement.
 */
export function isSocialFeaturesEnabled(): boolean {
  return process.env.NEXT_PUBLIC_ENABLE_SOCIAL_FEATURES?.trim().toLowerCase() === "true";
}
