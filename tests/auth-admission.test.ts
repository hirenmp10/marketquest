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

it("checks adult consent when an existing Auth user opens the workspace", async () => {
  const db = new PGlite();
  try {
    await db.exec(`
      create role anon; create role authenticated; create role supabase_auth_admin;
      create schema auth;
      create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz,raw_app_meta_data jsonb);
      create table public.profiles(id text primary key,onboarded integer,adult integer);
    `);
    await db.exec(await readFile(new URL("../supabase/operations/auth-admission.sql", import.meta.url), "utf8"));
    const owner = "00000000-0000-0000-0000-000000000001";
    const tx: import("../lib/db").Tx = {
      rows: async <T>(sql: string, values?: import("../lib/db").Value[]) => {
        let index = 0;
        return (await db.query<T>(sql.replace(/\?/g, () => "$" + ++index), values)).rows;
      },
      run: async () => { throw new Error("Admission should only read"); },
    };
    const { hasAdultAdmission } = await import("../lib/admission");
    await db.exec(`
      insert into marketquest_auth_private.admission_policy(privacy_notice_version) values('v1');
      insert into auth.users(id,email,email_confirmed_at) values('${owner}', 'owner@example.test', now());
    `);
    await expect(hasAdultAdmission(tx, owner)).resolves.toBe(false);
    await db.exec("insert into marketquest_auth_private.approved_learners values('owner@example.test',now(),now(),'v1',null)");
    await expect(hasAdultAdmission(tx, owner)).resolves.toBe(true);
    await expect(hasAdultAdmission(tx, owner, true)).resolves.toBe(false);
    await db.exec(`insert into public.profiles values('${owner}',1,1)`);
    await expect(hasAdultAdmission(tx, owner, true)).resolves.toBe(true);
    await db.exec(`update auth.users set raw_app_meta_data='{"marketquest_guardian_consent":{}}'`);
    await expect(hasAdultAdmission(tx, owner, true)).resolves.toBe(false);
    await db.exec("update marketquest_auth_private.approved_learners set revoked_at=now()");
    await expect(hasAdultAdmission(tx, owner)).resolves.toBe(false);
  } finally {
    await db.close();
  }
});
