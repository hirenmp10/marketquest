import type { Tx } from "./db";

export async function hasAdultAdmission(tx: Tx, owner: string, requireProfile = false) {
  const [row] = await tx.rows<{ admitted: boolean }>(
    `SELECT EXISTS (
      SELECT 1 FROM auth.users u
      JOIN marketquest_auth_private.approved_learners a ON a.email=lower(btrim(u.email))
      JOIN marketquest_auth_private.admission_policy p USING (privacy_notice_version)
      LEFT JOIN public.profiles profile ON profile.id=u.id::text
      WHERE u.id::text=? AND u.email_confirmed_at IS NOT NULL
        AND a.adult_verified_at<=now() AND a.privacy_accepted_at<=now() AND a.revoked_at IS NULL
        AND (?=0 OR (
          (profile.onboarded=0 OR profile.adult=1)
          AND NOT COALESCE(jsonb_exists(u.raw_app_meta_data, 'marketquest_guardian_consent'), false)
        ))
    ) AS admitted`,
    [owner, requireProfile ? 1 : 0],
  );
  return row?.admitted === true;
}
