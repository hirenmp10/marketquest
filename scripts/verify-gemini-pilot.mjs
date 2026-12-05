// Runs only on an explicitly opted-in Vercel build for the isolated project.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { setTimeout as delay } from "node:timers/promises";
import { createClient } from "@supabase/supabase-js";
import postgres from "postgres";

if (process.env.MQ_VERIFY_GEMINI_PILOT_BUILD === "1") await verify();

async function verify() {
  const ref = "qpfuhlnnlrhvnxakzvld";
  const supabase = "https://" + ref + ".supabase.co";
  const origin = "https://marketquest-auth-test.vercel.app";
  const live = process.env.MQ_VERIFY_GEMINI_PILOT_LIVE === "1";
  const base = live ? origin : "http://127.0.0.1:3146";
  assert.equal(process.env.VERCEL, "1");
  assert.equal(process.env.APP_MODE, "hosted");
  assert.equal(process.env.NEXT_PUBLIC_SUPABASE_URL, supabase);
  assert.equal(process.env.APP_ORIGIN, origin);
  assert.equal(process.env.AI_GEMINI_UNBILLED_CONFIRMED, "true");
  assert.equal(process.env.AI_PAID_CALLS_ENABLED, "false");
  assert.equal(process.env.EMAIL_ENABLED, "false");
  assert.ok(process.env.GEMINI_API_KEY);
  const fingerprint = process.env.MQ_GEMINI_EXPECTED_SHA256?.trim().toLowerCase();
  if (fingerprint) {
    assert.match(fingerprint, /^[0-9a-f]{64}$/);
    const actual = createHash("sha256").update(process.env.GEMINI_API_KEY).digest("hex");
    assert.ok(actual === fingerprint, "Configured secret must match the fingerprint from AI Studio");
    console.log("Configured Gemini secret matched the independently supplied fingerprint.");
  }
  const database = new URL(process.env.DATABASE_URL);
  assert.ok(
    database.hostname === "db." + ref + ".supabase.co" ||
      (database.hostname.endsWith(".pooler.supabase.com") &&
        decodeURIComponent(database.username).endsWith("." + ref)),
    "Only the isolated database may be used",
  );
  const sql = postgres(database.toString(), {
    ssl: {
      ca: await readFile(".deploy/supabase-ca.pem", "utf8"),
      rejectUnauthorized: true,
    },
    max: 1,
    prepare: false,
    connect_timeout: 10,
  });
  const fixtures = [];
  const env = { ...process.env };
  delete env.MQ_VERIFY_GEMINI_PILOT_BUILD;
  const server = live ? null : spawn(process.execPath, [
    "node_modules/next/dist/bin/next", "start", "--hostname", "127.0.0.1", "--port", "3146",
  ], { env, stdio: "ignore" });

  async function command(op, token, data) {
    const response = await fetch(base + "/api/game", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        origin,
        ...(token ? { authorization: "Bearer " + token } : {}),
      },
      body: JSON.stringify({ op, data, resultOnly: true }),
      signal: AbortSignal.timeout(28_000),
    });
    assert.equal(response.status, token ? 200 : 401, op + " response");
    return (await response.json()).result;
  }

  async function createFixture(admitted) {
    const id = randomUUID();
    const email = "gemini-qa-" + id + "@example.test";
    const secret = randomBytes(32).toString("base64url");
    const client = createClient(supabase, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    await sql.begin(async (tx) => {
      await tx`
        insert into auth.users
          (instance_id,id,aud,role,email,encrypted_password,email_confirmed_at,
           confirmation_token,recovery_token,email_change,email_change_token_new,
           raw_app_meta_data,raw_user_meta_data,created_at,updated_at)
        values
          ('00000000-0000-0000-0000-000000000000',${id},'authenticated','authenticated',
           ${email},extensions.crypt(${secret},extensions.gen_salt('bf')),now(),'','','','',
           '{"provider":"email","providers":["email"]}'::jsonb,'{}'::jsonb,now(),now())
      `;
      await tx`
        insert into auth.identities
          (provider_id,user_id,identity_data,provider,last_sign_in_at,created_at,updated_at)
        values
          (${id},${id},jsonb_build_object('sub',${id}::text,'email',${email}::text,'email_verified',true),
           'email',now(),now(),now())
      `;
      if (admitted) {
        // A reserved synthetic address exercises the policy. This is never a participant consent record.
        const rows = await tx`
          insert into marketquest_auth_private.approved_learners
            (email,adult_verified_at,privacy_accepted_at,privacy_notice_version)
          select ${email},now(),now(),privacy_notice_version from marketquest_auth_private.admission_policy
          returning email
        `;
        assert.equal(rows.length, 1);
      }
    });
    fixtures.push({ id, email, client });
    const { data, error } = await client.auth.signInWithPassword({ email, password: secret });
    assert.ok(!error && data.session);
    assert.equal(data.user.id, id);
    const token = data.session.access_token;
    await command("state", token);
    await sql`update public.profiles set adult=1,onboarded=1,preferences=${JSON.stringify({
      level: "Confident", difficulty: "Challenge", minutes: "30", goal: "Manage my allowance",
    })} where id=${id}`;
    return { id, email, token };
  }

  const consent = "gemini-pilot-v1";
  const ask = (token, cloudConsent, style = "With Indian examples") =>
    command("mentor", token, {
      question: "How can I make a budget with an Indian student allowance?",
      previousQuestion: "Is an emergency reserve part of capital planning?",
      style,
      context: true,
      cloudConsent,
    });
  const usage = (id) => sql`
    select provider,tokens,model,rate_paise_per_million
    from ai_usage join ai_meter on usage_id=ai_usage.id where owner=${id} order by tokens
  `;

  try {
    let ready = false;
    for (let i = 0; i < 25 && (!server || server.exitCode === null); i++) {
      const response = await fetch(base, { signal: AbortSignal.timeout(1200) }).catch(() => null);
      if (response?.ok) { ready = true; break; }
      await delay(500);
    }
    assert.ok(ready, "Isolated build is serving HTTP");
    await command("state");
    const blocked = await createFixture(false);
    const learner = await createFixture(true);
    assert.equal(await command("aiQuota", blocked.token), null);
    const beforeQuota = await command("aiQuota", learner.token);
    assert.ok(beforeQuota?.remaining.learnerPerDay > 1);
    assert.equal(beforeQuota.limits.requestsPerMinute, Number(process.env.AI_GEMINI_MAX_RPM));
    assert.equal(beforeQuota.limits.requestsPerDay, Number(process.env.AI_MAX_DAILY_REQUESTS));
    assert.equal(beforeQuota.limits.tokensPerMinute, Number(process.env.AI_GEMINI_MAX_TPM));
    assert.equal(beforeQuota.limits.tokensPerDay, Number(process.env.AI_DAILY_BUDGET));
    assert.equal(beforeQuota.limits.learnerPerDay, Number(process.env.AI_MAX_REQUESTS_PER_USER));
    assert.match((await ask(blocked.token, consent)).source, /^Offline/);
    assert.match((await ask(learner.token, undefined)).source, /^Offline/);
    assert.match((await ask(learner.token, true)).source, /^Offline/);
    assert.equal((await usage(blocked.id)).length + (await usage(learner.id)).length, 0);
    if (live) {
      const offline = await command("daily", learner.token);
      assert.equal(offline.source, "Offline curriculum studio");
      const afterOffline = await command("aiQuota", learner.token);
      assert.equal(afterOffline.remaining.learnerPerDay, beforeQuota.remaining.learnerPerDay);
      assert.equal((await usage(learner.id)).length, 0);
      console.log("Public pilot verified: higher limits, admission, consent and quota-neutral offline practice.");
      return;
    }

    const start = new Date();
    if (start.getUTCSeconds() >= 40) await delay(61_000 - (start.getTime() % 60_000));
    const before = performance.now();
    const parallel = await Promise.all([
      ask(learner.token, consent),
      ask(learner.token, consent),
    ]);
    const fresh = parallel.filter(({ source }) => source === "AI-guided reference tutor");
    assert.equal(fresh.length, 1, "Parallel requests must share a single generation lease");
    const [answer] = fresh;
    assert.equal(answer.source, "AI-guided reference tutor", "Gemini mentor returned validated output");
    assert.match(answer.text, /budget|allowance|expenses/i);
    assert.match(answer.text, /₹/);
    console.log("Gemini mentor and grounded INR example passed in " + Math.round(performance.now() - before) + " ms");
    const cached = await ask(learner.token, consent);
    assert.equal(cached.source, "Cached AI-guided references");
    assert.equal(cached.text, answer.text);
    assert.equal((await usage(learner.id)).length, 1);

    await sql`update marketquest_auth_private.approved_learners set revoked_at=now() where email=${learner.email}`;
    assert.match((await ask(learner.token, consent)).source, /^Offline/);
    await sql`update marketquest_auth_private.approved_learners set revoked_at=null where email=${learner.email}`;
    const afterQuota = await command("aiQuota", learner.token);
    assert.equal(afterQuota.remaining.learnerPerDay, beforeQuota.remaining.learnerPerDay - 1);
    assert.ok(afterQuota.remaining.requestsPerDay <= beforeQuota.remaining.requestsPerDay - 1);
    assert.equal((await usage(learner.id)).length, 1, "Cache and denied requests use no new quota");
    console.log("Cohort, scoped consent, revocation, duplicate prevention, cache and quota reporting passed");

    const offline = await command("daily", blocked.token, { cloudConsent: consent });
    assert.equal(offline.source, "Offline curriculum studio");
    assert.ok(offline.questions.length >= 2);

    if (afterQuota.retryAfterMs > 0) await delay(afterQuota.retryAfterMs + 500);
    if (!afterQuota.remaining.requestsPerMinute) await delay(60_000);
    const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date());
    const yesterday = new Date(Date.parse(today + "T12:00:00Z") - 86_400_000).toISOString().slice(0, 10);
    await sql`
      insert into daily_sessions(owner,day,plan,result,opened) values
      (${learner.id},${yesterday},${JSON.stringify({ review: "1-1", company: "FIXTURE" })},
       ${JSON.stringify({ practice: [{ objective: "1-1", correct: false }] })},1)
    `;
    const daily = await command("daily", learner.token, { cloudConsent: consent });
    assert.equal(daily.source, "AI learning studio · gemini", "Gemini daily session passed validation");
    assert.equal(daily.practiceDifficulty, "Balanced");
    assert.match(daily.revisionReason, /missed recently/);
    const [stored] = await sql`select plan from daily_sessions where owner=${learner.id} and day=${daily.day}`;
    const questions = JSON.parse(stored.plan).questions;
    const first = questions[0];
    assert.equal(Number(first.choices[first.correct]), expectedAnswer(first.prompt), "Independent INR arithmetic");
    const picks = questions.map(({ correct }) => correct);
    const graded = await command("gradeDaily", learner.token, { day: daily.day, picks });
    assert.equal(graded.score, questions.length);
    assert.equal(graded.xp, questions.length * 10);
    assert.deepEqual(await command("gradeDaily", learner.token, { day: daily.day, picks }), graded);
    assert.deepEqual((await command("daily", learner.token, { cloudConsent: consent })).questions, daily.questions);
    const records = await usage(learner.id);
    assert.equal(records.length, 2);
    assert.ok(records.every(({ provider, tokens, model, rate_paise_per_million }) =>
      provider === "gemini" && tokens > 0 && model === "gemini-3.1-flash-lite" && rate_paise_per_million === 0));
    console.log(JSON.stringify({
      exactInrArithmetic: true, adaptiveRevision: true, dailyGradingIdempotent: true,
      freeModel: records[0].model, meteredTokens: records.map(({ tokens }) => tokens),
    }));
  } finally {
    server?.kill();
    try {
      for (const { id, email, client } of fixtures) {
        await client.auth.signOut({ scope: "local" });
        await sql.begin(async (tx) => {
          await tx`delete from generation_jobs where key like ${"%/" + id + "/%"}`;
          await tx`delete from rate_limits where key in (${"cmd/" + id},${"gemini-free/learner-spacing/" + id})`;
          await tx`delete from marketquest_auth_private.approved_learners where email=${email}`;
          await tx`delete from auth.users where id=${id} and email=${email}`;
        });
        const [row] = await sql`select exists(select 1 from public.wallets where owner=${id}) as remaining`;
        assert.equal(row.remaining, false);
      }
    } finally {
      await sql.end();
    }
  }
}

function expectedAnswer(prompt) {
  const cases = [
    [/spends ₹(\d+) each month.*covers (\d+) months/, (each, n) => each * n],
    [/sells (\d+) items for ₹(\d+) each.*costs ₹(\d+)/, (n, price, cost) => n * (price - cost)],
    [/received ₹(\d+) over the last (\d+) months/, (total, n) => total / n],
    [/(\d+) monthly instalments of ₹(\d+) and an upfront fee of ₹(\d+)/, (n, emi, fee) => n * emi + fee],
    [/has ₹(\d+) and pays ₹(\d+) for each of (\d+)/, (total, cost, n) => total - cost * n],
  ];
  for (const [pattern, compute] of cases) {
    const match = prompt.match(pattern);
    if (match) return compute(...match.slice(1).map(Number));
  }
  assert.fail("The quiz did not use a supported numerical exercise");
}
