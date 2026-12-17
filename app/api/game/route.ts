import { replay, scenarioCursor } from "@/lib/replay";
import { learningContexts, learningTimes, lessonDifficulties, onboardingCommand, readOnboarding } from "@/lib/onboarding";
import { independentGameResults } from "@/lib/game-operations";
import { prepareDaily, gradeDaily } from "@/lib/daily";
import { observations } from "@/lib/observations";
import { getHeadlines } from "@/lib/news";
import { isolatedReviewOrigin, readCommand } from "@/lib/request";
import { administer } from "@/lib/admin";
import { after, NextRequest, NextResponse } from "next/server";
import { z, ZodError } from "zod";
import { setTimeout as delay } from "node:timers/promises";
import { randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { transaction, DomainError, mode, type Tx } from "@/lib/db";
import { previewKeyMatches, PreviewKeyRequired } from "@/lib/preview";
import { hostedAccount, identify, ProductionAdmissionRequired, rate } from "@/lib/identity";
import { assign, answer, lessonHint, seed } from "@/lib/lessons";
import { lessonLevels } from "@/lib/learning";
import { coach, coachFeedback, coachQuestion, coachSubmission, matchCoachTopics } from "@/lib/coach";
import { orderInput, place, cancel, settle } from "@/lib/trading";
import { companies, marketSnapshot } from "@/lib/market";
import { snapshot } from "@/lib/state";
import {
  avatarXp,
  explorerAvatars,
  dayIST,
  objectives,
} from "@/lib/curriculum";
import { startAssessment, gradeAssessment } from "@/lib/assessment";
import { answerPlacement, placementAnswer, placementTopics, startPlacement } from "@/lib/placement";
import { timeZones } from "@/lib/notifications";
import { contribute } from "@/lib/challenges";
import { blockMember, groupAction, leaveMembership, requireLeagueEligibility } from "@/lib/social";
import { prepareDraft, mentorReply, adaptiveMentor, geminiPilotStatus } from "@/lib/ai";
import { geminiPilotConsent } from "@/lib/gemini-pilot";
import { calculators, calculate, expenseCategories } from "@/lib/finance";
import { pushInfo, registerPush, removePush, setPushPreferences, testPush } from "@/lib/push";
import type { PrivateLearning } from "@/lib/privacy";
export const runtime = "nodejs";
export const maxDuration = 30;
const short = z.string().trim().min(1).max(80),
  symbol = z.enum(companies.map((c) => c.symbol));
const profile = z.object({
  name: z.string().trim().min(2).max(32),
  adult: z.boolean(),
  share: z.boolean(),
  shareAchievements: z.boolean().optional(),
  level: z.enum(["Beginner", "Some experience", "Confident"]),
  goal: short,
  minutes: z.enum(learningTimes),
  context: z.enum(learningContexts).optional(),
  difficulty: z.enum(lessonDifficulties).optional(),
  reminder: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
  remind: z.boolean(),
  emailRemind: z.boolean().default(false),
  zone: z.enum(timeZones).default("Asia/Kolkata"),
  quietFrom: z
    .string()
    .regex(/^([01]\d|2[0-3]):[0-5]\d$/)
    .default("21:00"),
  quietUntil: z
    .string()
    .regex(/^([01]\d|2[0-3]):[0-5]\d$/)
    .default("08:00"),
  topics: z.string().max(160),
  assessment: z.enum(["essentials", "borrow", "skip"]),
  avatar: z.enum(explorerAvatars),
});
async function action(tx: Tx, id: string, op: string, data: unknown, privateLearning: PrivateLearning) {
  if (privateLearning && ["group", "groupTask", "removeMember", "blockMember"].includes(op))
    throw new DomainError("Learning leagues require verified adult eligibility.", 403);
  switch (op) {
    case "replay": return replay(id,data);
    case "scenarioFrame": {
      const frame=z.object({id:z.string().max(100),minute:z.number().int().min(0).max(180),token:z.string().length(64).optional()}).parse(data);
      const [item]=await tx.rows<{seed:number;start:number}>("SELECT seed,start FROM scenarios WHERE id=?",[frame.id]);
      if(!item) throw new DomainError("Choose a saved scenario");
      const token=scenarioCursor(id,frame.id,frame.minute,frame.token);
      return {token,close:marketSnapshot(Number(item.start)+frame.minute,item.seed)[0].price};
    }
    case "pushPreferences": return setPushPreferences(tx, id, data);
    case "pushConnect": return registerPush(tx, id, data);
    case "pushDisconnect": return removePush(tx, id, data);
    case "gradeDaily": {
      const v = z
        .object({
          day: z.iso.date(),
          picks: z.array(z.number().int().min(0).max(2)).min(1).max(5),
        })
        .parse(data);
      return gradeDaily(tx, id, v.day, v.picks);
    }
    case "observations":
    case "newsExplanation":
    case "daily":
    case "news":
    case "state":
      return null;
    case "onboarding": {
      const update = onboardingCommand.parse(data);
      const [current] = await tx.rows<{ preferences: string }>(
        "SELECT preferences FROM profiles WHERE id=?", [id],
      );
      const prefs = JSON.parse(current.preferences);
      const previous = readOnboarding(prefs.onboarding);
      if ((previous?.revision ?? null) !== update.revision)
        return { conflict: true };
      if (update.choices) {
        const { interests, ...choices } = update.choices;
        Object.assign(prefs, choices, {
          topics: [...new Set(interests)].join(", "),
          track: choices.level === "Beginner" ? "Guided fundamentals" : "Applied practice",
        });
      }
      prefs.onboarding = JSON.stringify({
        step: update.step,
        status: update.status,
        revision: (previous?.revision ?? -1) + 1,
      });
      await tx.run("UPDATE profiles SET preferences=? WHERE id=?", [JSON.stringify(prefs), id]);
      return { conflict: false };
    }
    case "profile": {
      const p = profile.parse(data);
      if (privateLearning && (p.adult || p.share || p.emailRemind))
        throw new DomainError("This workspace is limited to private learning.", 403);
      if (avatarXp[p.avatar]) {
        const [earned] = await tx.rows<{ xp: number }>(
          "SELECT COALESCE(SUM(amount),0) AS xp FROM xp WHERE owner=?",
          [id],
        );
        if (Number(earned.xp) < avatarXp[p.avatar])
          throw new DomainError("Earn more learning XP to unlock this avatar");
      }
      if (p.share && !p.adult)
        throw new DomainError("Learning leagues are available to adults only");
      if (p.share && /@/.test(p.name)) throw new DomainError("Choose a nickname without an email address before sharing.");
      if (!p.adult) await tx.run("DELETE FROM push_devices WHERE owner=?", [id]);
      if (!p.adult || !p.share) {
        await tx.run("DELETE FROM leagues WHERE creator=?", [id]);
        await leaveMembership(tx, id);
      }
      const [old] = await tx.rows<{
        share: number;
        adult: number;
        onboarded: number;
        preferences: string;
      }>("SELECT share,adult,onboarded,preferences FROM profiles WHERE id=?", [id]);
      for (const [kind, value] of [
        ["share", p.share],
        ["adult", p.adult],
      ] as const) {
        if (!old.onboarded || old[kind] !== Number(value))
          await tx.run("INSERT INTO consent_records VALUES(?,?,?,?,?)", [
            randomUUID(),
            id,
            kind,
            Number(value),
            new Date().toISOString(),
          ]);
      }
      await tx.run(
        "UPDATE profiles SET name=?,preferences=?,adult=?,share=?,onboarded=1 WHERE id=?",
        [
          p.name,
          JSON.stringify({
            ...JSON.parse(old.preferences),
            ...p,
            remind: p.remind ? "on" : "off",
            track:
              p.assessment === "essentials"
                ? "Applied practice"
                : "Guided fundamentals",
          }),
          Number(p.adult),
          Number(p.share),
          id,
        ],
      );
      return null;
    }
    case "lesson": {
      if (typeof data === "string") return assign(tx, id, short.parse(data));
      const options = z.object({
        objective: short,
        level: z.enum(lessonLevels).optional(),
        fresh: z.boolean().optional(),
        previous: short.optional(),
      }).parse(data);
      return assign(tx, id, options.objective, options);
    }
    case "lessonHint":
      return lessonHint(tx, id, short.parse(data));
    case "startPlacement":
      return startPlacement(tx, id, placementTopics.parse(data));
    case "answerPlacement":
      return answerPlacement(tx, id, placementAnswer.parse(data));
    case "assessment":
      return startAssessment(
        tx,
        id,
        z.number().int().min(0).max(12).parse(data),
      );
    case "grade": {
      const p = z
        .object({
          id: z.uuid(),
          picks: z.array(z.number().int().min(0).max(2)).min(1).max(12),
        })
        .parse(data);
      return gradeAssessment(tx, id, p.id, p.picks);
    }
    case "answer": {
      const p = z
        .object({ id: short, choice: z.number().int().min(0).max(2) })
        .parse(data);
      return answer(tx, id, p.id, p.choice);
    }
    case "order":
      return place(tx, id, orderInput.parse(data));
    case "cancel":
      return cancel(tx, id, z.uuid().parse(data));
    case "watch": {
      const s = symbol.parse(data);
      await tx.run(
        "INSERT INTO activities VALUES(?,?,?) ON CONFLICT DO NOTHING",
        [id, dayIST(), "observation"],
      );
      const [v] = await tx.rows(
        "SELECT symbol FROM watchlist WHERE owner=? AND symbol=?",
        [id, s],
      );
      await tx.run(
        v
          ? "DELETE FROM watchlist WHERE owner=? AND symbol=?"
          : "INSERT INTO watchlist VALUES(?,?)",
        [id, s],
      );
      return null;
    }
    case "journal":
      return tx.run("INSERT INTO journals VALUES(?,?,?,?)", [
        randomUUID(),
        id,
        z.string().trim().min(5).max(800).parse(data),
        new Date().toISOString(),
      ]);
    case "groupTask":
      await requireLeagueEligibility(tx, id);
      await rate(tx, "task/" + id, 20);
      const groupTask = z.object({ league: z.uuid() }).parse(data);
      const [group] = await tx.rows<{ creator: string }>("SELECT creator FROM leagues WHERE id=?", [groupTask.league]);
      if (!group) throw new DomainError("Private league membership required", 403);
      if (group.creator !== id) await requireLeagueEligibility(tx, group.creator);
      return contribute(tx, id, data);
    case "group": {
      const v = z
        .object({
          action: z.enum(["create", "join", "leave", "renew", "revoke", "bookmark"]),
          value: short,
        })
        .parse(data);
      await rate(tx, "group/" + id, 8);
      return groupAction(tx, id, v.action, v.value);
    }
    case "blockMember": {
      const v = z.object({ group: z.uuid(), member: z.uuid() }).parse(data);
      await rate(tx, "group/" + id, 8);
      return blockMember(tx, id, v.group, v.member);
    }
    case "removeMember": {
      await requireLeagueEligibility(tx, id);
      const v = z.object({ group: z.uuid(), member: z.uuid() }).parse(data);
      const [g] = await tx.rows(
        "SELECT id FROM leagues WHERE id=? AND creator=?",
        [v.group, id],
      );
      if (!g || v.member === id)
        throw new DomainError("Group owner access required", 403);
      await tx.run(
        "INSERT INTO league_exclusions VALUES(?,?) ON CONFLICT DO NOTHING",
        [v.group, v.member],
      );
      return leaveMembership(tx, v.member, v.group);
    }
    case "removeExpense":
      return tx.run("DELETE FROM expenses WHERE id=? AND owner=?", [
        z.uuid().parse(data),
        id,
      ]);
    case "expense": {
      const p = z
        .object({
          category: z.enum(expenseCategories),
          amount: z.number().int().positive().max(100000000),
          day: z.iso.date(),
          requestId: z.uuid(),
        })
        .parse(data);
      await tx.run(
        "INSERT INTO expenses VALUES(?,?,?,?,?,?) ON CONFLICT(owner,request_id) DO NOTHING",
        [randomUUID(), id, p.category, p.amount, p.day, p.requestId],
      );
      return null;
    }
    case "plan": {
      const p = z
        .object({ tool: short, values: z.array(z.number()).max(8) })
        .parse(data);
      const c = calculators.find((k) => k.name === p.tool);
      if (!c || calculate(c, p.values) === null)
        throw new DomainError("Choose valid scenario assumptions");
      await tx.run(
        "INSERT INTO activities VALUES(?,?,?) ON CONFLICT DO NOTHING",
        [id, dayIST(), "lab"],
      );
      await tx.run(
        "INSERT INTO plans VALUES(?,?,?) ON CONFLICT(owner,tool) DO UPDATE SET inputs=excluded.inputs",
        [id, p.tool, JSON.stringify(p.values)],
      );
      return null;
    }
    case "coach":
      return coach(tx, id, coachQuestion.parse(data));
    case "coachAnswer": {
      const { id: exercise, choice } = coachSubmission.parse(data);
      return coachFeedback(tx, id, exercise, choice);
    }
    case "mentor": {
      const p = z
        .object({
          question: z.string().trim().min(2).max(600),
          style: short,
          context: z.boolean(),
          previousQuestion: z.string().trim().max(600).optional(),
          cloudConsent: z.union([z.boolean(), z.literal(geminiPilotConsent)]).optional(),
        })
        .parse(data);
      if (process.env.NEXT_PUBLIC_GEMINI_PILOT !== "true") {
        const topics = matchCoachTopics(p.previousQuestion ?? "").slice(0, 3).map(({ topic }) => topic.id);
        const reply = await coach(tx, id, coachQuestion.parse({
          question: p.question,
          learning: p.context,
          topics,
          ...(p.style === "In detail" ? { level: "Expert" } : {}),
        }));
        return { source: "Offline reference mentor", topic: "title" in reply ? reply.title : "", text: reply.text };
      }
      let topic = "Needs and wants";
      let mastery: string[] = [];
      let portfolio = "Portfolio context is off.";
      if (p.context) {
        const [lessons, scores, [holding], [mistake]] = await Promise.all([
          tx.rows<{ event: string }>(
            "SELECT event FROM xp WHERE owner=? AND event LIKE 'lesson/%'",
            [id],
          ),
          tx.rows<{ objective: string }>(
            "SELECT objective FROM mastery WHERE owner=? AND score<2",
            [id],
          ),
          tx.rows<{ symbol: string }>(
            "SELECT symbol FROM holdings WHERE owner=? AND qty>0 ORDER BY basis DESC,symbol LIMIT 1",
            [id],
          ),
          p.style === "Explain my mistake"
            ? tx.rows<{ objective: string }>(
                "SELECT l.objective FROM attempts a JOIN lessons l ON l.id=a.lesson WHERE a.owner=? AND a.correct=0 ORDER BY a.created DESC,a.id DESC LIMIT 1",
                [id],
              )
            : [],
        ]);
        const completed = new Set(
          lessons.map((lesson) => lesson.event.slice(7)),
        );
        topic = (
          objectives.find((objective) => !completed.has(objective.id)) ??
          objectives.at(-1)!
        ).title;
        if (mistake)
          topic =
            objectives.find((item) => item.id === mistake.objective)?.title ??
            topic;
        mastery = scores.flatMap((score) => {
          const objective = objectives.find(
            (item) => item.id === score.objective,
          );
          return objective ? [objective.title] : [];
        });
        portfolio = holding
          ? "Your largest holding by cost is " + holding.symbol + "."
          : "Your virtual portfolio is all cash.";
      }
      return {
        source: "Offline reference mentor",
        topic,
        text: mentorReply(
          p.previousQuestion
            ? p.previousQuestion + " · " + p.question
            : p.question,
          p.style,
          topic,
          mastery,
          portfolio,
        ),
      };
    }
    case "admin":
      return administer(tx, id, data);
    case "delete":
      if (data !== "DELETE") throw new DomainError("Type DELETE to confirm");
      return tx.run("DELETE FROM profiles WHERE id=?", [id]);
    default:
      throw new DomainError("Unknown command", 404);
  }
}
export async function POST(req: NextRequest) {
  try {
    const origin = req.headers.get("origin");
    if (
      origin &&
      !isolatedReviewOrigin(origin) &&
      (process.env.APP_ORIGIN
        ? origin !== process.env.APP_ORIGIN
        : ![
            "http://" + req.headers.get("host"),
            "https://" + req.headers.get("host"),
          ].includes(origin))
    )
      throw new DomainError("Invalid request origin", 403);
    if (!req.headers.get("content-type")?.startsWith("application/json"))
      throw new DomainError("JSON required", 415);
    const { op, data, resultOnly } = z
      .object({
        op: short,
        data: z.unknown().optional(),
        resultOnly: z.boolean().optional(),
      })
      .parse(await readCommand(req));
    const account = await hostedAccount(req);
    const verified = account?.id ?? null;
    const privateLearning = account?.privateLearning ?? null;
    const preview = mode() === "preview";
    const canStart =
      op === "state" &&
      (!preview ||
        previewKeyMatches(req.headers.get("x-marketquest-preview-key")));
    const { id, token, initialState } = await transaction(async (tx) => {
      const actor = await identify(
        tx,
        verified,
        req.cookies.get("mq_session")?.value,
        canStart,
      );
      await seed(tx);
      await rate(tx, "cmd/" + actor.id, 160);
      return { ...actor, initialState: op === "state" ? await snapshot(tx, actor.id, privateLearning) : null };
    });
    if (op === "delete" && verified && data === "DELETE") {
      const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
      if (!key)
        throw new DomainError(
          "Account deletion requires administrator configuration",
          503,
        );
      const { error } = await createClient(
        process.env.NEXT_PUBLIC_SUPABASE_URL!,
        key,
      ).auth.admin.deleteUser(verified);
      if (error) throw new DomainError("Deletion could not be completed", 503);
    }
    if(op==="order" || op==="cancel"){
      // Commit the bounded catch-up even if the subsequent order is stale or rejected.
      if(!await transaction(tx=>settle(tx,id))) throw new DomainError("Reconciling virtual orders. Refresh before submitting again.",409);
    }
    let result: unknown =
      op === "state" ||
      (op === "delete" && verified && data === "DELETE") ||
      (!["mentor","coach","replay","scenarioFrame"].includes(op) && independentGameResults.has(op))
        ? null
        : await transaction((tx) => action(tx, id, op, data, privateLearning));
    if (op === "daily") {
      const consent = z.object({ cloudConsent: z.literal(geminiPilotConsent).optional() }).optional().parse(data ?? undefined);
      result = await prepareDaily(id, undefined, true, consent?.cloudConsent === geminiPilotConsent);
    }
    if (op === "pushInfo") result = await transaction((tx) => pushInfo(tx, id));
    if (op === "pushTest") {
      const test = z.union([z.string(), z.object({ endpoint: z.string(), background: z.literal(true) })]).parse(data);
      result = typeof test === "string" ? await testPush(id, test) : await testPush(id, test.endpoint, (send) => {
        after(async () => {
          await delay(12000);
          if (!await send().catch(() => false)) console.warn("MarketQuest background test delivery unconfirmed");
        });
      });
    }
    if (op === "aiQuota") result = await geminiPilotStatus(id);
    if (op === "news") result = await getHeadlines();
    if (op === "observations")
      result = await observations(z.enum(["economic", "quote"]).parse(data));
    if (op === "newsExplanation") {
      const url = z.url().max(2048).parse(data);
      const feed = await getHeadlines(),
        article = feed.items.find((h) => h.url === url);
      if (!article)
        throw new DomainError("This authorized headline is unavailable");
      const fallback = {
        source: "Curriculum reference",
        text: article.context,
      };
      result =
        process.env.NEWS_AI_ALLOWED === "true"
          ? await adaptiveMentor(
              id,
              article.headline,
              "Explain the financial concept in this headline",
              fallback,
            )
          : fallback;
    }
    if (op === "mentor" && process.env.NEXT_PUBLIC_GEMINI_PILOT === "true") {
      const q = z
        .object({
          question: z.string().trim().min(2).max(600),
          style: short,
          previousQuestion: z.string().trim().max(600).optional(),
          cloudConsent: z.union([z.boolean(), z.literal(geminiPilotConsent)]).optional(),
        })
        .parse(data);
      const { source, text, topic } = result as { source: string; text: string; topic: string };
      result = await adaptiveMentor(
        id,
        q.question,
        q.style,
        { source, text },
        { previousQuestion: q.previousQuestion, cloudConsent: q.cloudConsent, topic },
      );
    }
    if (op === "lesson") {
      const preparation = typeof data === "string" ? await prepareDraft(id, data) : "";
      result = { ...(result as object), preparation };
    }
    const state =
      op === "delete" || (resultOnly && independentGameResults.has(op))
        ? null
        : initialState ?? await transaction((tx) => snapshot(tx, id, privateLearning));
    const res = NextResponse.json(
      { result, state },
      { headers: { "Cache-Control": "private, no-store" } },
    );
    const embedded =
      preview && req.headers.get("x-marketquest-embedded") === "1";
    const cookieOptions = {
      httpOnly: true,
      sameSite: embedded ? ("none" as const) : ("strict" as const),
      secure: preview || req.nextUrl.protocol === "https:",
      partitioned: embedded,
      path: "/",
    };
    if (token || op === "delete")
      res.cookies.set("mq_session", token || "", {
        ...cookieOptions,
        maxAge: op === "delete" ? 0 : 2592000,
      });
    return res;
  } catch (e) {
    const status =
      e instanceof DomainError
        ? e.status
        : e instanceof ZodError || e instanceof SyntaxError
          ? 400
          : 500;
    if (status === 500) {
      const category = e instanceof Error ? e.name : "Unknown";
      console.error("MarketQuest server error", category);
      await transaction((tx) =>
        tx.run("INSERT INTO app_errors VALUES(?,?,?,?)", [
          randomUUID(),
          "/api/game",
          category,
          new Date().toISOString(),
        ]),
      ).catch(() => {});
    }
    return NextResponse.json(
      {
        ...(e instanceof PreviewKeyRequired
          ? { code: "preview_key_required" }
          : e instanceof ProductionAdmissionRequired
            ? { code: "admission_required" }
            : {}),
        error:
          e instanceof DomainError
            ? e.message
            : status === 400
              ? "Check the submitted values."
              : "Unable to complete this action. Check server configuration and retry.",
      },
      { status, headers: { "Cache-Control": "no-store" } },
    );
  }
}
