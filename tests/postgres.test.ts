import { it, expect, vi } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import type { Tx, Value } from "../lib/db";
import { identify } from "../lib/identity";
import { place } from "../lib/trading";
import { administer } from "../lib/admin";
import { snapshot } from "../lib/state";
import { assign } from "../lib/lessons";
import { randomUUID } from "node:crypto";
it("runs the exchange and academy on PostgreSQL and enforces isolation and Auth deletion", async () => {
  const pg = new PGlite();
  try {
    await pg.exec(
      "CREATE ROLE anon; CREATE ROLE authenticated; CREATE SCHEMA auth; CREATE TABLE auth.users(id uuid PRIMARY KEY); CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$ SELECT current_setting('request.jwt.claim.sub',true)::uuid $$; GRANT USAGE ON SCHEMA auth TO authenticated;",
    );
    for (const f of [
      "001_core.sql",
      "002_rls.sql",
      "003_learning.sql",
      "004_hosted.sql",
      "005_daily.sql",
      "006_daily_rls.sql",
    ])
      await pg.exec(readFileSync("supabase/migrations/" + f, "utf8"));
    const a = "db95e347-1ef6-498c-8ac3-97babfe8a400",
      b = "008e07f8-649c-460a-9b82-1969846ea5cf";
    for (const id of [a, b])
      await pg.query("INSERT INTO auth.users(id) VALUES($1)", [id]);
    for (const id of [a, b])
      await pg.query("INSERT INTO profiles(id,created) VALUES($1,$2)", [
        id,
        "2026-01-01",
      ]);
    await pg.exec(readFileSync("supabase/seed.sql", "utf8"));
    await pg.exec(readFileSync("supabase/seed.sql", "utf8"));
    const execute = (query: string, args: Value[] = []) => {
      let n = 0;
      return pg.query(
        query.replace(/\?/g, () => "$" + ++n),
        args,
      );
    };
    const tx: Tx = {
      rows: async <T>(q: string, args?: Value[]) =>
        (await execute(q, args)).rows as T[],
      run: async (q, args) => {
        await execute(q, args);
      },
    };
    await identify(tx, a);
    await identify(tx, b);
    const t = Math.floor(Date.now() / 60000);
    await place(
      tx,
      a,
      {
        symbol: "PRSM",
        kind: "market",
        cap: 0,
        side: "buy",
        qty: 2,
        tick: t,
        requestId: randomUUID(),
      },
      t,
    );
    const state = await snapshot(tx, a);
    expect(state.wallet.holdings[0].qty).toBe(2);
    expect(state.equity.at(-1)).toBe(
      state.wallet.cash + 2 * state.market[0].price,
    );
    const lesson = await assign(tx, b, "1-1");
    expect(lesson.title).toBe("Needs and wants");
    vi.stubEnv("APP_MODE", "hosted");
    vi.stubEnv("ADMIN_USER_IDS", a);
    try {
      await expect(administer(tx, b, { action: "list" })).rejects.toThrow(
        "Administrator access required",
      );
      await administer(tx, a, { action: "xp", value: "55" });
      const desk = await administer(tx, a, {
        action: "enrolment",
        value: "paused",
      });
      expect(
        desk.settings.some(
          (row) => row.key === "lesson_xp" && row.value === "55",
        ),
      ).toBe(true);
      expect(desk.audit).toHaveLength(2);
    } finally {
      vi.unstubAllEnvs();
    }
    await pg.exec(
      "SET ROLE authenticated; SELECT set_config('request.jwt.claim.sub','" +
        a +
        "',false);",
    );
    expect((await pg.query("SELECT id FROM profiles")).rows).toEqual([
      { id: a },
    ]);
    await expect(pg.exec("UPDATE profiles SET share=1")).rejects.toThrow();
    await expect(pg.exec("SELECT * FROM wallets")).rejects.toThrow();
    await pg.exec("RESET ROLE;");

    await pg.query("DELETE FROM auth.users WHERE id=$1", [a]);
    expect(
      (await pg.query("SELECT owner FROM wallets WHERE owner=$1", [a])).rows,
    ).toHaveLength(0);
    expect(
      (await pg.query("SELECT owner FROM wallets WHERE owner=$1", [b])).rows,
    ).toHaveLength(1);
  } finally {
    await pg.close();
  }
});
