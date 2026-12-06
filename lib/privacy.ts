export const privacyNoticeVersion = "marketquest-india-v1";
export const productionSupabase = "https://vzdjnezimyxueawurdbc.supabase.co";
export type PrivateLearning = "guardian" | "unverified" | null;

function validPastDate(value: unknown, now: number) {
  if (typeof value !== "string") return false;
  const time = Date.parse(value);
  return Number.isFinite(time) && time <= now;
}

// These fields are written by the Auth administrator after verification.
// Learner-editable user metadata cannot grant access or enable sharing.
function guardianConsentIsCurrent(value: unknown, now: number) {
  if (typeof value !== "object" || value === null) return false;
  const record = value as Record<string, unknown>;
  return (
    record.notice === privacyNoticeVersion &&
    validPastDate(record.verifiedAt, now) &&
    validPastDate(record.consentedAt, now) &&
    record.revokedAt == null
  );
}

export function learningPrivacy(
  metadata: Record<string, unknown>,
  authUrl?: string,
  now = Date.now(),
): PrivateLearning | "suspended" {
  if (Object.hasOwn(metadata, "marketquest_guardian_consent"))
    return guardianConsentIsCurrent(metadata.marketquest_guardian_consent, now)
      ? "guardian"
      : "suspended";
  return authUrl?.trim() === productionSupabase &&
    !validPastDate(metadata.marketquest_adult_verified_at, now)
    ? "unverified"
    : null;
}
