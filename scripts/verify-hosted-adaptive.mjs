// Opt in only on an unassigned build pointed at the isolated Supabase project.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createECDH, randomBytes, randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { setTimeout as delay } from "node:timers/promises";
import { createClient } from "@supabase/supabase-js";
import postgres from "postgres";
import { generateVAPIDKeys } from "web-push";

if (process.env.MQ_VERIFY_ADAPTIVE_HOSTED === "1") await verify();

async function verify() {
  const ref = "qpfuhlnnlrhvnxakzvld";
  const auth = "https://" + ref + ".supabase.co";
  const origin = "https://marketquest-auth-test.vercel.app";
  const endpoint = "http://127.0.0.1:3148";
  assert.equal(process.env.VERCEL, "1");
  assert.equal(process.env.APP_MODE, "hosted");
  assert.ok(process.env.NEXT_PUBLIC_SUPABASE_URL === auth);
  assert.ok(process.env.APP_ORIGIN === origin);
  for (const flag of [
    "AI_PAID_CALLS_ENABLED",
    "AI_GEMINI_FREE_TIER_ENABLED",
    "NEXT_PUBLIC_GOOGLE_ENABLED",
    "EMAIL_ENABLED",
  ])
    assert.equal(process.env[flag], "false", flag);

  const database = new URL(process.env.DATABASE_URL);
  assert.ok(
    database.hostname === "db." + ref + ".supabase.co" ||
      (database.hostname.endsWith(".pooler.supabase.com") &&
        decodeURIComponent(database.username).endsWith("." + ref)),
    "The workspace database must be the isolated Supabase project",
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
  const pushReview = process.env.MQ_VERIFY_PUSH_REVIEW === "1";
  const vapid = pushReview ? generateVAPIDKeys() : null;
  if (pushReview) assert.equal(process.env.MQ_ISOLATED_REVIEW, "true");
  const server = spawn(
    process.execPath,
    [
      "node_modules/next/dist/bin/next",
      "start",
      "--hostname",
      "127.0.0.1",
      "--port",
      "3148",
    ],
    {
      stdio: "ignore",
      env: vapid ? {
        ...process.env,
        WEB_PUSH_ENABLED: "true",
        WEB_PUSH_PUBLIC_KEY: vapid.publicKey,
        WEB_PUSH_PRIVATE_KEY: vapid.privateKey,
        WEB_PUSH_STORAGE_KEY: randomBytes(32).toString("base64url"),
        WEB_PUSH_SUBJECT: "mailto:testing@example.test",
      } : process.env,
    },
  );

  async function command(op, token, data, status = 200, requestOrigin = origin) {
    const response = await fetch(endpoint + "/api/game", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        origin: requestOrigin,
        ...(token ? { authorization: "Bearer " + token } : {}),
      },
      body: JSON.stringify({
        op,
        data,
        resultOnly: ["mentor", "coach", "daily", "replay"].includes(op),
      }),
      signal: AbortSignal.timeout(25_000),
    });
    assert.equal(response.status, status, op + " HTTP status");
    return response.json();
  }

  function authClient() {
    return createClient(auth, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
  }

  async function createFixture(guardian) {
    const id = randomUUID();
    const email = "adaptive-qa-" + id + "@example.test";
    const password = randomBytes(32).toString("base64url");
    const date = new Date().toISOString();
    const metadata = {
      provider: "email",
      providers: ["email"],
      ...(guardian
        ? {
            marketquest_guardian_consent: {
              notice: "marketquest-india-v1",
              verifiedAt: date,
              consentedAt: date,
            },
          }
        : { marketquest_adult_verified_at: date }),
    };
    // Reserved test identities exercise the exact guardian policy on the
    // isolated database. These entries never represent real consent.
    await sql.begin(async (tx) => {
      await tx`
        insert into auth.users
          (instance_id,id,aud,role,email,encrypted_password,email_confirmed_at,
           confirmation_token,recovery_token,email_change,email_change_token_new,
           raw_app_meta_data,raw_user_meta_data,created_at,updated_at)
        values
          ('00000000-0000-0000-0000-000000000000',${id},'authenticated','authenticated',
           ${email},extensions.crypt(${password},extensions.gen_salt('bf')),now(),'','','','',
           ${sql.json(metadata)},'{}'::jsonb,now(),now())
      `;
      await tx`
        insert into auth.identities
          (provider_id,user_id,identity_data,provider,last_sign_in_at,created_at,updated_at)
        values
          (${id},${id},jsonb_build_object('sub',${id}::text,'email',${email}::text,'email_verified',true),
           'email',now(),now(),now())
      `;
    });
    fixtures.push({ id, email });
    const signIn = async () => {
      const { data, error } = await authClient().auth.signInWithPassword({
        email,
        password,
      });
      assert.ok(!error && data.session?.user.id === id, "Hosted email sign-in");
      return data.session.access_token;
    };
    return { id, email, token: await signIn(), signIn, metadata };
  }

  async function grade(owner, world, alternateToken) {
    const { result: exam } = await command("assessment", owner.token, world);
    assert.ok(exam.questions.every((q) => !("correct" in q)));
    const [stored] = await sql`
      select questions from assessments where owner=${owner.id} and id=${exam.id}
    `;
    const picks = JSON.parse(stored.questions).map(({ correct }) => correct);
    const data = { id: exam.id, picks };
    const tokens = [owner.token];
    if (alternateToken) tokens.push(alternateToken);
    const [submitted, concurrent] = await Promise.all(
      tokens.map((token) => command("grade", token, data)),
    );
    if (concurrent) {
      assert.deepEqual(concurrent.result, submitted.result);
      assert.equal(concurrent.state.xp, submitted.state.xp);
      assert.deepEqual(concurrent.state.mastery, submitted.state.mastery);
    }
    return { ...submitted, ...data };
  }

  try {
    if(process.env.MQ_VERIFY_ECONOMY_ONLY==="1")await (await import("./verify-economy.mjs")).checkPin(sql);
    let landing;
    for (let attempt = 0; attempt < 20 && !landing; attempt++) {
      const response = await fetch(endpoint, {
        signal: AbortSignal.timeout(1500),
      }).catch(() => null);
      if (response?.ok) landing = await response.text();
      else await delay(500);
    }
    assert.match(landing ?? "", /MarketQuest/);
    await command("state", null, undefined, 401);
    if (process.env.MQ_ISOLATED_REVIEW === "true") {
      assert.ok(process.env.VERCEL_URL, "Immutable review URL");
      await command("state", null, undefined, 401, "https://" + process.env.VERCEL_URL);
      await command("state", null, undefined, 403, "https://unrelated.example");
    }
    const guard = await createFixture(true);
    const adult = await createFixture(false);
    const { state: initial } = await command("state", guard.token);
    const { state: beginner } = await command("state", adult.token);
    assert.equal(initial.privateLearning, "guardian");
    assert.equal(beginner.privateLearning, null);
    assert.equal(beginner.next, "1-1");
    if (process.env.MQ_V4_SECRET) {
      assert.equal(beginner.marketVersion,4);
      assert.ok(beginner.market.every(company=>company.report && company.bars.length===96));
      assert.ok(!JSON.stringify(beginner).includes(process.env.MQ_V4_SECRET));
      const {result: explanation}=await command("coach",guard.token,{question:"Why did PRSM move?"});
      assert.match(explanation.text,/fictional|announcement/i);
      const {result: first}=await command("replay",adult.token,{index:1});
      const {result: second}=await command("replay",adult.token,{prior:first.prior,signature:first.signature,decision:"Hold",reason:"Consider liquidity risk"});
      assert.equal(second.prior.prices.length,2);
      assert.equal((await command("state",adult.token)).state.wallet.cash,beginner.wallet.cash);
      console.log("Hosted fictional economy, Coach and separated replay passed.");
    }
    await command("group", guard.token, { action: "create", value: "QA" }, 403);

    if (vapid) {
      await command("profile", adult.token, {
        name: "Push fixture", adult: true, share: false, level: "Beginner",
        goal: "Build a savings habit", minutes: "5", reminder: "18:00", remind: false,
        topics: "", assessment: "skip", avatar: "Compass",
      });
      const subscription = {
        endpoint: "https://fcm.googleapis.com/fcm/send/hosted-fixture-" + randomUUID(),
        keys: {
          p256dh: createECDH("prime256v1").generateKeys().toString("base64url"),
          auth: randomBytes(16).toString("base64url"),
        },
      };
      const data = { subscription, categories: ["revision"] };
      await command("pushConnect", guard.token, data, 403);
      await command("pushConnect", adult.token, { subscription }, 403);
      const { state } = await command("pushConnect", adult.token, data);
      assert.deepEqual(state.devicePush, { enabled: true, categories: ["revision"] });
      const { result } = await command("pushInfo", adult.token);
      assert.equal(result.key, vapid.publicKey);
      assert.equal(result.devices, 1);
      await command("pushPreferences", adult.token, { enabled: false, categories: [] });
      assert.equal((await command("pushInfo", adult.token)).result.devices, 0);
      console.log("Hosted Push verification passed: the first connection saved opt-in and one device, guardian and renewal guards held, and opt-out removed the fixture device.");
      return;
    }

    if(process.env.MQ_BENCHMARK!=="1") for (const owner of [guard, adult])
      for (const level of ["Foundation", "Practice", "Mastery", "Expert"]) {
        const { result } = await command("lesson", owner.token, {
          objective: "5-5",
          level,
        });
        assert.equal(result.difficulty, level);
        assert.equal(result.source, "Offline learning studio");
      }

    const priorProfile = {
      name: "Adaptive fixture",
      adult: false,
      share: false,
      level: "Beginner",
      goal: "Build a savings habit",
      minutes: "5",
      reminder: "18:00",
      remind: false,
      topics: "Investing",
      assessment: "skip",
      avatar: "Compass",
    };
    await command("profile", guard.token, priorProfile);
    await sql`insert into xp values (${guard.id},'lesson/1-1',40,${initial.today})`;
    await sql`insert into mastery values (${guard.id},'1-1',2,2,${initial.today})`;
    const { state: ready } = await command("state", guard.token);
    const { state: existing } = await command("order", guard.token, {
      symbol: ready.market[0].symbol,
      side: "buy",
      kind: "market",
      qty: 2,
      cap: 0,
      requestId: randomUUID(),
      tick: ready.tick,
    });
    assert.equal(existing.orders[0].status, "filled");
    assert.equal(existing.wallet.holdings[0].qty, 2);

    if(process.env.MQ_VERIFY_ECONOMY_ONLY === "1"){
      assert.ok(process.env.MQ_V4_SECRET);
      assert.equal(process.env.MQ_ISOLATED_REVIEW,"true");
      assert.equal(existing.wallet.cash+existing.wallet.holdings[0].basis,ready.wallet.cash);
      const {result: summary}=await command("coach", guard.token,{question:"Explain my portfolio concentration and fees",portfolio:true});
      assert.match(summary.text,/100.0% of invested value/);
      if(process.env.MQ_BENCHMARK==="1"){
        const {checkFallback,checkSettlement}=await import("./verify-economy.mjs");
        await checkFallback(guard,existing);
        const {state:restored}=await command("state",guard.token);
        assert.deepEqual(restored.orders,existing.orders);
        assert.deepEqual(restored.wallet,existing.wallet);
        await checkSettlement(sql,adult);
      }
      console.log("Hosted isolated fill, wallet reconciliation and consented concentration check passed.");
      return;
    }
    const secondToken = await guard.signIn();
    assert.notEqual(secondToken, guard.token);
    for (let i = 0; i < 3; i++) {
      const placement = await grade(guard, 0, secondToken);
      assert.equal(placement.result.score, 7);
      assert.equal(placement.result.rewards, 0);
      const replay = await command("grade", guard.token, {
        id: placement.id,
        picks: placement.picks,
      });
      assert.deepEqual(replay.result, placement.result);
      assert.equal(replay.state.xp, existing.xp);
      assert.equal(placement.state.mastery.find((item) => item.objective === "1-3").score, 1);
    }
    const checked = await grade(guard, 5, secondToken);
    assert.equal(checked.result.score, 10);
    assert.equal(checked.state.xp - existing.xp, checked.result.rewards);
    assert.equal(
      checked.state.mastery.find((item) => item.objective === "5-5").score,
      3,
    );
    const retake = await grade(guard, 5);
    assert.equal(retake.result.rewards, 0);
    assert.equal(retake.state.mastery.find((item) => item.objective === "5-5").score, 3);
    // Advance revision urgency independently of the certification milestone.
    await sql`update mastery set review=${initial.today} where owner=${guard.id} and objective='5-5'`;
    const { result: earlyCase } = await command("lesson", secondToken, {
      objective: "5-5",
      level: "Expert",
      fresh: true,
    });
    const [earlyQuestion] = await sql`select body from lessons where id=${earlyCase.id}`;
    const early = await command("coachAnswer", secondToken, {
      id: earlyCase.id,
      choice: JSON.parse(earlyQuestion.body).correct,
    });
    const priorAttempts = early.state.mastery.find((item) => item.objective === "5-5").attempts;
    assert.equal(early.state.mastery.find((item) => item.objective === "5-5").score, 3);
    assert.equal(early.result.earned, 0);
    const [milestone] = await sql`select day from activities where owner=${guard.id} and kind='expert-eligible/5-5'`;
    assert.ok(milestone.day > initial.today, "Revision does not advance certification");
    await sql`update activities set day=${initial.today} where owner=${guard.id} and kind='expert-eligible/5-5'`;
    const { result: expert } = await command("lesson", guard.token, {
      objective: "5-5",
      level: "Expert",
      fresh: true,
      previous: earlyCase.id,
    });
    const [lesson] = await sql`select body from lessons where id=${expert.id}`;
    const expertAnswer = { id: expert.id, choice: JSON.parse(lesson.body).correct };
    const submissions = await Promise.all([guard.token, secondToken].map((token) =>
      command("answer", token, expertAnswer),
    ));
    for (const submission of submissions) {
      const mastery = submission.state.mastery.find((item) => item.objective === "5-5");
      assert.equal(mastery.score, 4);
      assert.equal(mastery.attempts, priorAttempts + 1);
    }
    assert.equal(submissions.reduce((xp, submission) => xp + submission.result.earned, 0), 40);
    assert.equal(
      (await command("lesson", secondToken, "5-5")).result.difficulty,
      "Expert",
    );
    assert.equal(
      (await command("lesson", secondToken, "3-1")).result.difficulty,
      "Foundation",
    );
    assert.equal(
      (await command("lesson", adult.token, beginner.next)).result.difficulty,
      "Foundation",
    );

    const today = initial.today;
    if (process.env.MQ_ISOLATED_REVIEW === "true") {
      const topic = { question: "Explain risk and return", learning: true };
      const { result: advancedCoach } = await command("coach", secondToken, topic, 200, "https://" + process.env.VERCEL_URL);
      const { result: beginnerCoach } = await command("coach", adult.token, topic);
      assert.deepEqual(advancedCoach.topics, ["5-5"]);
      assert.equal(advancedCoach.level, "Expert");
      assert.equal(beginnerCoach.level, "Foundation");
      assert.notEqual(advancedCoach.text, beginnerCoach.text);
      const { result: unrelated } = await command("coach", secondToken, {
        question: "How do tidal turbines work?", topics: advancedCoach.topics,
      });
      assert.deepEqual(unrelated.topics, []);
      assert.match(unrelated.text, /outside the reviewed curriculum/);
      const { result: compound } = await command("coach", secondToken, {
        question: "Calculate compound interest on ₹10,000 at 10% annually over two years",
      });
      assert.match(compound.text, /Interest earned: .*₹2,100\.00/);
      assert.match(compound.text, /Ending balance .*₹12,100\.00/);
      const { result: clarification } = await command("coach", adult.token, { question: "Explain with other example." });
      assert.match(clarification.text, /Which topic/);
      const { result: stock } = await command("coach", adult.token, { question: "I want to understand stocks." });
      assert.equal(stock.path, "stocks");
      assert.equal(stock.pathLinks[0].id, "6-1");
      const { result: alternate } = await command("coach", adult.token, {
        question: "Explain with other example.", topics: stock.topics, path: stock.path, variant: 1,
      });
      assert.match(alternate.text, /Indore cycle maker/);
      const { result: business } = await command("coach", secondToken, {
        question: "How do I start business from small scale to large scale?",
      });
      assert.equal(business.path, "business");
      assert.equal(business.adventure, "shop");
      assert.match(business.text, /break-even[\s\S]*working capital[\s\S]*hiring/);
      const { result: revisedTerm } = await command("coach", secondToken, {
        question: "What about five years?", topics: compound.topics, calculation: compound.calculation,
      });
      assert.match(revisedTerm.text, /₹16,105\.10/);
      console.log("Hosted Finance Coach verified Expert and Foundation explanations, the exact review origin, and uncertain-topic handling.");
    }
    const { result: advancedPlan } = await command("daily", secondToken);
    const { result: beginnerPlan } = await command("daily", adult.token);
    assert.equal(advancedPlan.source, "Offline curriculum studio");
    assert.equal(beginnerPlan.source, "Offline curriculum studio");
    assert.equal(beginnerPlan.objective, "1-1");
    assert.equal(advancedPlan.optionalChallenge, "5-5");
    assert.notDeepEqual(advancedPlan.questions, beginnerPlan.questions);
    assert.deepEqual(
      (await command("daily", guard.token)).result,
      advancedPlan,
    );
    if (process.env.MQ_ISOLATED_REVIEW === "true") {
      const { result: missed } = await command("coach", secondToken, {
        action: "practice", topics: ["5-5"], level: "Expert", previous: expert.id,
      });
      const [question] = await sql`select body from lessons where id=${missed.practice.id}`;
      const miss = { id: missed.practice.id, choice: (JSON.parse(question.body).correct + 1) % 3 };
      const misses = await Promise.all([guard.token, secondToken].map((token) =>
        command("coachAnswer", token, miss),
      ));
      for (const attempt of misses) {
        assert.equal(attempt.result.ok, false);
        const mastery = attempt.state.mastery.find((item) => item.objective === "5-5");
        assert.equal(mastery.score, 4);
        assert.equal(mastery.attempts, priorAttempts + 2);
      }
      const { result: revision } = await command("coach", secondToken, { action: "revision", learning: true });
      assert.deepEqual(revision.topics, ["5-5"]);
      assert.match(revision.text, /recent answer/);
      console.log("Hosted acceptance passed for independent sessions, once-only mastery and XP, Expert revision, and exact INR feedback.");
    }
    assert.match(
      (
        await command("mentor", secondToken, {
          question: "How does compound interest work?",
          style: "With Indian examples",
          context: false,
        })
      ).result.source,
      /^Offline/,
    );
    const [metering] =
      await sql`select count(*)::int as n from ai_usage where owner in (${guard.id},${adult.id})`;
    assert.equal(metering.n, 0);

    const { state: final } = await command("state", secondToken);
    assert.deepEqual(final.wallet, existing.wallet);
    assert.deepEqual(final.orders, existing.orders);
    assert.deepEqual(final.profile.preferences, existing.profile.preferences);
    assert.ok(final.completed.includes("1-1"));
    assert.deepEqual(
      final.mastery.find((item) => item.objective === "1-1"),
      existing.mastery.find((item) => item.objective === "1-1"),
    );
    const [storedGuard] = await sql`
      select raw_app_meta_data->'marketquest_guardian_consent' as consent from auth.users where id=${guard.id}
    `;
    assert.deepEqual(
      storedGuard.consent,
      guard.metadata.marketquest_guardian_consent,
    );
    assert.equal(advancedPlan.day, today);
    assert.equal(final.privateLearning, "guardian");
    console.log(
      "Hosted V1.1 verification passed: both eligibility paths access all levels, perfect placement retakes award zero XP, world XP is once-only, cross-device mastery is retained, and wallet, orders, preferences and guardian consent stay intact. Daily plans and mentor used no AI.",
    );
  } finally {
    server.kill();
    try {
      for (const { id, email } of fixtures) {
        await sql.begin(async (tx) => {
          await tx`delete from rate_limits where key=${"cmd/" + id}`;
          await tx`delete from auth.users where id=${id} and email=${email}`;
        });
        const [row] =
          await sql`select exists(select 1 from public.wallets where owner=${id}) as remaining`;
        assert.equal(row.remaining, false, "Temporary hosted fixture removed");
      }
    } finally {
      await sql.end();
    }
  }
}
