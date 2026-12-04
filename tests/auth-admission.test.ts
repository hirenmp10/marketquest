import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
import { expect, it } from "vitest";

it("limits new Auth users to approved adult learners with recorded consent", async () => {
  const db = new PGlite();
  try {
    await db.exec("create role anon; create role authenticated; create role supabase_auth_admin;");
    const install = await readFile(
      new URL("../supabase/operations/auth-admission.sql", import.meta.url),
      "utf8",
    );
    await db.exec(install);
    await db.exec(install);
    await db.exec(`
      insert into marketquest_auth_private.admission_policy (privacy_notice_version) values ('pilot');
      insert into marketquest_auth_private.approved_learners values
        ('approved@example.test', now(), now(), 'pilot', null),
        ('stale@example.test', now(), now(), 'old', null),
        ('revoked@example.test', now(), now(), 'pilot', now()),
        ('pending@example.test', now(), now() + interval '1 day', 'pilot', null);
      set role supabase_auth_admin;
    `);

    const admit = async (email: string | null, provider: "email" | "google") => {
      const event = {
        user: {
          email,
          app_metadata: { provider },
          user_metadata: { adult: true, consent: true },
        },
      };
      const result = await db.query<{ decision: unknown }>(
        "select public.mq_before_user_created($1::jsonb) as decision",
        [JSON.stringify(event)],
      );
      return result.rows[0].decision;
    };

    for (const provider of ["email", "google"] as const) {
      await expect(admit(" Approved@Example.Test ", provider)).resolves.toEqual({});
      for (const email of ["stale@example.test", "revoked@example.test", "pending@example.test", "unknown@example.test", null]) {
        await expect(admit(email, provider)).resolves.toMatchObject({ error: { http_code: 403 } });
      }
    }
    await expect(db.exec("delete from marketquest_auth_private.approved_learners"))
      .rejects.toThrow(/permission denied/);
    for (const role of ["anon", "authenticated"]) {
      await db.exec("reset role; set role " + role);
      await expect(admit("approved@example.test", "email")).rejects.toThrow(/permission denied/);
      await expect(db.exec("select * from marketquest_auth_private.approved_learners"))
        .rejects.toThrow(/permission denied/);
    }
  } finally {
    await db.close();
  }
});
