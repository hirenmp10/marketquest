import { createHash } from "node:crypto";
import { z } from "zod";
import { aiConfiguration, boundedCall, configuredProvider, generationPending } from "./ai";
import { DomainError, transaction, type Tx } from "./db";
import { objectives, dayIST, streakOf } from "./curriculum";
import { createLesson } from "./lessons";
import { challengeObjective, lessonLevels, levelForScore, recommendObjective, recordEvidence, suggestedLevel, type LessonLevel, type Mastery } from "./learning";
import { claimExercise } from "./exercise-evidence";
import { companies } from "./market";
import { marketEvent } from "./providers";
import { learningContexts } from "./onboarding";
import { prerequisiteIds } from "./coach-topics";

const text = z.string().trim().min(8).max(500);
const coachSchema = z
  .object({
    lesson: text,
    revision: text,
    challenge: text,
    feedback: text,
    exercise: z.enum(["margin", "reserve", "budget", "allowance", "emi"]),
    units: z.number().int().min(2).max(12),
    amount: z.number().int().min(20).max(2000),
  })
  .strict();
type Coach = z.infer<typeof coachSchema>;
type Question = {
  objective?: string;
  level?: LessonLevel;
  prompt: string;
  choices: string[];
  correct: number;
  reason: string;
};
type Plan = {
  learningKey?: string;
  day: string;
  weekly: boolean;
  weeklySummary?: string;
  economicActivity?: string;
  revisionReason?: string;
  practiceDifficulty?: "Guided" | "Balanced" | "Challenge";
  minutes: number;
  level: string;
  objective: string;
  review: string;
  optionalChallenge?: string;
  company: string;
  source: string;
  lesson: string;
  revision: string;
  challenge: string;
  questions: Question[];
};
type Result = {
  score: number;
  total: number;
  xp: number;
  feedback: string[];
  recovered?: boolean;
  practice?: { objective: string; correct: boolean }[];
};
type Stored = { plan: string; result: string | null; opened: number };
type Prefs = {
  zone?: string;
  minutes?: string;
  topics?: string;
  goal?: string;
  level?: string;
  difficulty?: string;
  context?: string;
  placement?: unknown;
};
export function learningDay(zone = "Asia/Kolkata", date = new Date()) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: zone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}
function exercise(
  kind: Coach["exercise"] | "spread" | "prices" | "allocation",
  units: number,
  amount: number,
  variant: number,
): Question {
  const cost = amount + units * 5;
  const [prompt, value, reason] =
    kind === "allocation"
      ? ([`A fictional portfolio of ₹${amount * 200} is split equally between two funds. One fund falls ${units}% and the other is unchanged. How many rupees does the portfolio lose?`, amount * units, "Apply the rate to the half invested in the falling fund, not to the entire portfolio."] as const)
      : kind === "spread"
      ? ([`A fictional quote shows a bid of ₹${amount} and an ask of ₹${cost}. What would buying then selling ${units} shares at those quotes cost before fees?`, (cost - amount) * units, "Multiply the difference between buy and sell quotes by the number of shares."] as const)
      : kind === "prices"
        ? ([`A fictional yearly basket costs ₹${amount * 100}. Prices rise ${units}%. How many extra rupees does the basket cost?`, amount * units, "Multiply the original price by the rate divided by 100."] as const)
      : kind === "reserve"
      ? ([
          `A learner spends ₹${amount} each month on essentials. What reserve covers ${units} months?`,
          amount * units,
          `Multiply ₹${amount} by ${units} months.`,
        ] as const)
      : kind === "margin"
        ? ([
            `A fictional shop sells ${units} items for ₹${cost} each. Each costs ₹${amount} to make. What is the total contribution before fixed costs?`,
            (cost - amount) * units,
            `Subtract ₹${amount} from ₹${cost}, then multiply by ${units}.`,
          ] as const)
        : kind === "allowance"
          ? ([
              `A learner received ₹${cost * units} over the last ${units} months. Their allowance varies. If they use this average as a planning estimate, how much is it per month?`,
              cost,
              `Divide the total allowance by ${units}. A budget should still leave room for a lower month.`,
            ] as const)
          : kind === "emi"
            ? ([
                `A fictional loan has ${units} monthly instalments of ₹${cost} and an upfront fee of ₹${amount}. How much is paid altogether?`,
                units * cost + amount,
                `Multiply ₹${cost} by ${units} and add the ₹${amount} fee. Comparing the total can reveal costs that a low monthly EMI hides.`,
              ] as const)
            : ([
            `A student has ₹${cost * units} and pays ₹${amount} for each of ${units} essentials. How many rupees remain?`,
            (cost - amount) * units,
            `Subtract the total cost of ${units} essentials from ₹${cost * units}.`,
          ] as const);
  const numbers = [value, value + units, value + amount + units],
    offset = variant % 3;
  const choices = [...numbers.slice(offset), ...numbers.slice(0, offset)].map(
    String,
  );
  return {
    prompt,
    choices,
    correct: choices.indexOf(String(value)),
    reason: reason + " The answer is ₹" + value + ".",
  };
}
const objective = (id: string) => objectives.find((o) => o.id === id)!;
const readMastery = (tx: Tx, owner: string) => tx.rows<Mastery>(
  "SELECT objective,score,attempts,review FROM mastery WHERE owner=? ORDER BY review,score,objective",
  [owner],
);
function learningKey(mastery: Mastery[], prefs: Prefs, activeMisses: string[]) {
  return createHash("sha256").update(JSON.stringify([
    mastery, activeMisses, prefs.minutes, prefs.topics, prefs.goal, prefs.difficulty, prefs.level, prefs.context, prefs.placement,
  ])).digest("hex");
}
async function generate(
  tx: Tx,
  owner: string,
  day: string,
  prefs: Prefs,
  mastery: Mastery[],
  activeMisses: string[],
): Promise<Plan> {
  const [learned, last] = await Promise.all([
    tx.rows<{ event: string }>(
      "SELECT event FROM xp WHERE owner=? AND event LIKE 'lesson/%'", [owner],
    ),
    tx.rows<{ plan: string }>(
      "SELECT plan FROM daily_sessions WHERE owner=? AND day<? ORDER BY day DESC LIMIT 3", [owner, day],
    ),
  ]);
  const completed = new Set(learned.map((r) => r.event.slice(7)));
  const next = recommendObjective(mastery, [...completed], prefs.goal, prefs.placement);
  const skills = new Map(mastery.map((item) => [item.objective, item.score]));
  const recent = last.map((r) => (JSON.parse(r.plan) as Plan).review);
  const outstanding = new Set(activeMisses);
  const weakest = mastery.find((item) => item.score <= 1 && item.review <= day);
  const missed = objectives.find((item) => item.id === activeMisses[0]);
  const optionalChallenge = challengeObjective(mastery);
  const practiceDifficulty = weakest || missed || !mastery.length
    ? "Guided"
    : optionalChallenge
      ? "Challenge"
      : "Balanced";
  const seed = createHash("sha256")
    .update(
      JSON.stringify([
        owner,
        day,
        prefs.goal,
        prefs.topics,
        prefs.level,
        prefs.context,
        completed.size,
      ]),
    )
    .digest()
    .readUInt32BE();
  const priority = (m: Mastery) =>
    (m.review <= day ? 16 : 0) +
    (2 - Math.min(2, m.score)) * 4 +
    Number(m.attempts > 1) * 2 -
    Number(recent.includes(m.objective)) * 3 +
    Number(
      (prefs.topics || "")
        .toLowerCase()
        .includes(objective(m.objective).title.toLowerCase()),
    );
  const due = mastery.find((item) => item.review <= day);
  const review =
    missed?.id ??
    [...mastery].sort((a, b) => priority(b) - priority(a))[0]?.objective ??
    next.id;
  const weekly = new Date(day + "T12:00:00Z").getUTCDay() === 0;
  const recentCompanies = new Set(
    last.map((r) => (JSON.parse(r.plan) as Plan).company),
  );
  const selection = companies.filter((c) => !recentCompanies.has(c.symbol));
  const company = selection[seed % selection.length];
  const preferredExercise: Record<string, Parameters<typeof exercise>[0]> = {
    "Manage my allowance": "allowance",
    "Build a savings habit": "reserve",
    "Learn business basics": "margin",
    "Understand markets": "allocation",
    "Practise trading": "spread",
    "Understand the economy": "prices",
  };
  const preferred = preferredExercise[prefs.goal || ""];
  const exerciseKind = preferred ?? (["margin", "reserve", "budget", "allowance", "emi"] as const)[seed % 5];
  const recentExercises = new Set(
    last.map(({ plan }) => (JSON.parse(plan) as Plan).questions?.[0]?.prompt),
  );
  const units = 2 + (seed % 11);
  let amount = 50 + (seed % 950);
  let practical = exercise(exerciseKind, units, amount, seed);
  while (recentExercises.has(practical.prompt)) {
    practical = exercise(exerciseKind, units, ++amount, seed);
  }
  const questions = [practical];
  const minutes = Number(prefs.minutes || 20);
  const count = minutes <= 5 ? 1 : minutes >= 25 ? 4 : minutes >= 15 ? 3 : 2;
  let available = minutes - 2;
  const recentPrompts = new Set(last.flatMap(({ plan }) =>
    ((JSON.parse(plan) as Plan).questions ?? []).filter(({ objective }) => objective).map(({ prompt }) => prompt),
  ));
  const nearby = objectives.filter((item) => {
    const prerequisite = prerequisiteIds[item.id];
    return item.world === next.world &&
      (!prerequisite || completed.has(prerequisite) || (skills.get(prerequisite) ?? 0) >= 3);
  });
  const scheduled = new Set([review, next.id, ...mastery.map((m) => m.objective), ...completed]);
  const choices = [...new Set([...scheduled, ...nearby.map(({ id }) => id)])];
  for (let i = 0; i < choices.length && questions.length <= count; i++) {
    const id = choices[i];
    if (!scheduled.has(id) && questions.length > 1) break;
    const score = skills.get(id) ?? 0;
    const guided = outstanding.has(id) || prefs.difficulty === "Guided";
    const level = !guided && !skills.has(id)
      ? suggestedLevel(prefs.placement, id) ?? levelForScore(score)
      : levelForScore(guided ? Math.max(0, score - 1) : score);
    const cost = level === "Expert" ? 3 : 2;
    if (cost > available) continue;
    const lessonScore = level === "Expert" ? 4 : lessonLevels.indexOf(level);
    const variant = (seed % 1000) + i;
    let base = createLesson(id, variant, lessonScore, undefined, prefs.context);
    if (recentPrompts.has(base.scenario)) {
      base = createLesson(id, variant + 1, lessonScore, undefined, prefs.context);
      if (recentPrompts.has(base.scenario)) continue;
    }
    available -= cost;
    questions.push({
      objective: id,
      level,
      prompt: base.scenario,
      choices: base.choices,
      correct: base.correct,
      reason: base.reason,
    });
  }
  const context = learningContexts.findIndex((item) => item === prefs.context);
  const nextLevel = suggestedLevel(prefs.placement, next.id) ?? "Foundation";
  const nextScore = skills.get(next.id) ?? (nextLevel === "Expert" ? 4 : lessonLevels.indexOf(nextLevel));
  const caseStudy = [
    "Imagine a class project must keep enough cash for supplies. Explain why a share price that moves sharply is a poor way to store that budget.",
    "Imagine a school enterprise buys materials from this business. Explain how higher input costs could affect both businesses.",
    "Imagine a fictional first-pay budget includes a short-term goal. Compare keeping a reserve with exposing that money to swings in a single company.",
    "Compare this fictional business with one in a different sector. Name one risk diversification could reduce and one risk that would remain.",
  ][context < 0 ? seed % learningContexts.length : context];
  return {
    learningKey: learningKey(mastery, prefs, activeMisses),
    day,
    weekly,
    ...(weekly
      ? {
          weeklySummary:
            "You have completed " +
            completed.size +
            " curriculum objectives. " +
            mastery.filter((item) => item.review <= day).length +
            " concepts are due for review. This mastery check starts with " +
            objective(review).title +
            ".",
        }
      : {}),
    minutes,
    practiceDifficulty,
    revisionReason: missed
      ? "Revisit a concept you missed recently, using a fresh example."
      : due
        ? "This concept is due for spaced review."
        : "Recall the key idea before trying today’s application.",
    level: prefs.level || "Beginner",
    objective: next.id,
    review,
    ...(optionalChallenge ? { optionalChallenge } : {}),
    company: company.symbol,
    economicActivity: marketEvent(
      Date.parse(day + "T12:00:00Z") / 60000 + (seed % 1440),
    )[1],
    source: "Offline curriculum studio",
    lesson: createLesson(next.id, seed % 1000, nextScore, undefined, prefs.context).explanation,
    revision: objective(review).reference,
    challenge: `Study ${company.name} in the simulated exchange. ${caseStudy} You can finish this fictional activity without placing an order.`,
    questions,
  };
}
export async function ensureDaily(
  tx: Tx,
  owner: string,
  day: string,
  prefs: Prefs,
) {
  const get = () =>
    tx.rows<Stored>(
      "SELECT plan,result,opened FROM daily_sessions WHERE owner=? AND day=?",
      [owner, day],
    );
  const [existing] = await get();
  if (existing?.opened || existing?.result) return { ...existing, prepared: false };
  const saved = existing ? JSON.parse(existing.plan) as Plan : null;
  if (saved && !saved.learningKey) return { ...existing, prepared: false };
  const [mastery, mistakes] = await Promise.all([
    readMastery(tx, owner),
    tx.rows<{ kind: string }>(
      "SELECT kind FROM activities WHERE owner=? AND kind LIKE 'miss/%' AND day BETWEEN ? AND ? ORDER BY day DESC,kind LIMIT 8",
      [owner, new Date(Date.parse(day) - 7 * 86400000).toISOString().slice(0, 10), day],
    ),
  ]);
  const activeMisses = [...new Set(mistakes.map(({ kind }) => kind.slice(5)))];
  if (saved?.learningKey === learningKey(mastery, prefs, activeMisses)) return { ...existing, prepared: false };
  const plan = await generate(tx, owner, day, prefs, mastery, activeMisses);
  if (existing) {
    await tx.run(
      "UPDATE daily_sessions SET plan=? WHERE owner=? AND day=? AND opened=0 AND result IS NULL",
      [JSON.stringify(plan), owner, day],
    );
    return { ...(await get())[0], prepared: false };
  }
  await tx.run(
    "INSERT INTO daily_sessions(owner,day,plan) VALUES(?,?,?) ON CONFLICT DO NOTHING",
    [owner, day, JSON.stringify(plan)],
  );
  return { ...(await get())[0], prepared: true };
}
export function applyCoaching(plan: Plan, raw: unknown): Plan {
  const coach = coachSchema.parse(raw);
  for (const t of [
    coach.lesson,
    coach.revision,
    coach.challenge,
    coach.feedback,
  ])
    if (/https?:|guarantee|buy now|sell now|\d|₹|%/i.test(t))
      throw new Error("Unverified advice or numerical claim");
  const q = exercise(
    coach.exercise,
    coach.units,
    coach.amount,
    plan.day.charCodeAt(9),
  );
  return {
    ...plan,
    lesson: coach.lesson,
    revision: coach.revision,
    challenge: coach.challenge,
    source: "AI learning studio · " + process.env.AI_PROVIDER,
    questions: [
      { ...q, reason: q.reason + " " + coach.feedback },
      ...plan.questions.slice(1),
    ],
  };
}
export async function prepareDaily(
  owner: string,
  date = new Date(),
  open = true,
  pilotConsent = false,
) {
  const { day, row } = await transaction(async (tx) => {
    const [profile] = await tx.rows<{ preferences: string }>(
      "SELECT preferences FROM profiles WHERE id=?",
      [owner],
    );
    if (!profile) throw new DomainError("Account unavailable", 404);
    const prefs: Prefs = JSON.parse(profile.preferences),
      day = learningDay(prefs.zone, date);
    return { day, row: await ensureDaily(tx, owner, day, prefs) };
  });
  const plan: Plan = JSON.parse(row.plan),
    provider = configuredProvider();
  if (
    provider &&
    (aiConfiguration().tier !== "gemini-free" || (open && pilotConsent)) &&
    !row.opened &&
    !row.result &&
    plan.source === "Offline curriculum studio"
  ) {
    const schema = z.toJSONSchema(coachSchema, { target: "draft-7" });
    delete schema.$schema;
    const prompt =
      "Write a short Indian financial learning session. Use only the supplied approved reference facts. Explain the next lesson, propose a revision exercise and a fictional company observation challenge, and explain how to check an arithmetic answer. Select exercise operands in the structured fields; the server computes all answers. Do not include digits, prices, percentages, advice to invest or links in prose. " +
      JSON.stringify({
        reference: objective(plan.objective),
        revision: objective(plan.review),
        company: plan.company,
        minutes: [5, 10, 15, 20, 30].includes(plan.minutes) ? plan.minutes : 20,
        level: ["Beginner", "Some experience", "Confident"].includes(plan.level) ? plan.level : "Beginner",
        difficulty: plan.practiceDifficulty,
        weekly: plan.weekly,
      });
    const raw = await boundedCall(
      owner,
      "daily/" + owner + "/" + day,
      prompt,
      schema,
      provider,
      { pilotConsent },
    );
    if (raw === generationPending && open)
      throw new DomainError("This session is being prepared. Try opening it again in a moment.", 409);
    if (raw && raw !== generationPending) {
      let coached: Plan | undefined;
      try {
        coached = applyCoaching(plan, raw);
      } catch {
        /* Keep the verified curriculum session. */
      }
      if (coached)
        await transaction((tx) =>
          tx.run(
            "UPDATE daily_sessions SET plan=? WHERE owner=? AND day=? AND opened=0 AND result IS NULL AND plan=?",
            [JSON.stringify(coached), owner, day, row.plan],
          ),
        );
    }
  }
  return transaction(async (tx) => {
    if (open)
      await tx.run(
        "UPDATE daily_sessions SET opened=1 WHERE owner=? AND day=?",
        [owner, day],
      );
    const [saved] = await tx.rows<Stored>(
      "SELECT plan,result,opened FROM daily_sessions WHERE owner=? AND day=?",
      [owner, day],
    );
    const p: Plan = JSON.parse(saved.plan);
    delete p.learningKey;
    return {
      ...p,
      questions: p.questions.map(({ prompt, choices, level }) => ({
        prompt,
        choices,
        level,
      })),
      result: saved.result ? (JSON.parse(saved.result) as Result) : null,
    };
  });
}
export type DailySession = Awaited<ReturnType<typeof prepareDaily>>;
export async function gradeDaily(
  tx: Tx,
  owner: string,
  day: string,
  picks: number[],
): Promise<Result> {
  const [row] = await tx.rows<Stored>(
    "SELECT plan,result,opened FROM daily_sessions WHERE owner=? AND day=?",
    [owner, day],
  );
  if (!row?.opened) throw new DomainError("Open your daily session first");
  if (row.result) return JSON.parse(row.result);
  const plan: Plan = JSON.parse(row.plan);
  if (picks.length !== plan.questions.length)
    throw new DomainError("Answer each question");
  for (const [index, q] of plan.questions.entries()) {
    if (q.objective) await recordEvidence(tx, owner, q.objective, {
      correct: picks[index] === q.correct,
      level: q.level ?? "Foundation",
      repeated: !await claimExercise(tx, owner, q.objective, q.prompt, q.choices),
    });
  }
  const score = plan.questions.filter((q, i) => q.correct === picks[i]).length;
  const result = {
    score,
    total: picks.length,
    xp: score * 10,
    feedback: plan.questions.map((q, i) =>
      (q.correct === picks[i]
        ? "Correct. "
        : "You chose " + q.choices[picks[i]] + ". The answer is " + q.choices[q.correct] + ". ") + q.reason,
    ),
    practice: plan.questions.flatMap((q, i) =>
      q.objective ? [{ objective: q.objective, correct: q.correct === picks[i] }] : [],
    ),
  };
  const today = dayIST(),
    previous = (offset: number) =>
      new Date(Date.parse(today + "T12:00:00Z") - offset * 86400000)
        .toISOString()
        .slice(0, 10);
  if (score > 0 && (day === today || day === previous(1))) {
    const activity = (
      await tx.rows<{ created: string }>(
        "SELECT DISTINCT created FROM xp WHERE owner=?",
        [owner],
      )
    ).map((r) => r.created);
    const [recent] = await tx.rows(
      "SELECT day FROM activities WHERE owner=? AND kind='streak-recovery' AND day>=?",
      [owner, previous(7)],
    );
    if (
      !recent &&
      !activity.includes(previous(1)) &&
      activity.includes(previous(2)) &&
      streakOf(activity, previous(2)) >= 3
    ) {
      await tx.run(
        "INSERT INTO activities VALUES(?,?,'streak-recovery') ON CONFLICT DO NOTHING",
        [owner, previous(1)],
      );
      Object.assign(result, { recovered: true });
    }
  }
  await tx.run("UPDATE daily_sessions SET result=? WHERE owner=? AND day=?", [
    JSON.stringify(result),
    owner,
    day,
  ]);
  if (result.xp)
    await tx.run("INSERT INTO xp VALUES(?,?,?,?) ON CONFLICT DO NOTHING", [
      owner,
      "daily/" + day,
      result.xp,
      day,
    ]);
  return result;
}
