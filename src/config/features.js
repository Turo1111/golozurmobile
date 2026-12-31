// Feature flags for the current release.
//
// WhatsApp automation (Fase 1) is not deployed to production yet: gzapi still
// lacks the groups/service/worker endpoints, so the screens stay hidden even
// for admins. Flip to true once those endpoints are live.
export const WHATSAPP_AUTOMATION_ENABLED = false;

// Temporary entry point for the form inputs preview (mock data only).
// Flip to false / remove once the new input system is approved and migrated.
export const INPUT_SHOWCASE_ENABLED = true;
