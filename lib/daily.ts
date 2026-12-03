import { createHash } from "node:crypto";
import { z } from "zod";
import { boundedCall, configuredProvider } from "./ai";
import { DomainError, transaction, type Tx } from "./db";
import { objectives, dayIST, streakOf } from "./curriculum";
import { createLesson, type Mastery } from "./lessons";
import { companies } from "./market";
import { marketEvent } from "./providers";

const text = z.string().trim().min(8).max(500);
const coachSchema = z
  .object({
    lesson: text,
    revision: text,
    challenge: text,
    feedback: text,
    exercise: z.enum(["margin", "reserve", "budget"]),
    units: z.number().int().min(2).max(12),
    amount: z.number().int().min(20).max(2000),
  })
  .strict();
type Coach = z.infer<typeof coachSchema>;
type Question = {
  prompt: string;
  choices: string[];
  correct: number;
  reason: string;
};
type Plan = {
  day: string;
  weekly: boolean;
  weeklySummary?: string;
  economicActivity?: string;
  minutes: number;
  level: string;
  objective: string;
  review: string;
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
};
type Stored = { plan: string; result: string | null; opened: number };
type Prefs = {
  zone?: string;
  minutes?: string;
  topics?: string;
  goal?: string;
  level?: string;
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
  kind: Coach["exercise"],
  units: number,
  amount: number,
  variant: number,
): Question {
  const cost = amount + units * 5;
  const [prompt, value, reason] =
    kind === "reserve"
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
async function generate(
  tx: Tx,
  owner: string,
  day: string,
  prefs: Prefs,
): Promise<Plan> {
  const completed = new Set(
    (
      await tx.rows<{ event: string }>(
        "SELECT event FROM xp WHERE owner=? AND event LIKE 'lesson/%'",
        [owner],
      )
    ).map((r) => r.event.slice(7)),
  );
  const next =
    objectives.find((o) => !completed.has(o.id)) || objectives.at(-1)!;
  const mastery = await tx.rows<Mastery>(
    "SELECT objective,score,attempts,review FROM mastery WHERE owner=? ORDER BY review,score,objective",
    [owner],
  );
  const last = await tx.rows<{ plan: string }>(
    "SELECT plan FROM daily_sessions WHERE owner=? AND day<? ORDER BY day DESC LIMIT 3",
    [owner, day],
  );
  const recent = last.map((r) => (JSON.parse(r.plan) as Plan).review);
  const seed = createHash("sha256")
    .update(
      JSON.stringify([
        owner,
        day,
        prefs.goal,
        prefs.topics,
        prefs.level,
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
  const review =
    mastery.sort((a, b) => priority(b) - priority(a))[0]?.objective || next.id;
  const weekly = new Date(day + "T12:00:00Z").getUTCDay() === 0;
  const recentCompanies = new Set(
    last.map((r) => (JSON.parse(r.plan) as Plan).company),
  );
  const selection = companies.filter((c) => !recentCompanies.has(c.symbol));
  const company = selection[seed % selection.length];
  const preferredExercise: Record<string, Coach["exercise"]> = {
    "Manage my allowance": "budget",
    "Build a savings habit": "reserve",
    "Learn business basics": "margin",
  };
  const preferred = preferredExercise[prefs.goal || ""];
  const exerciseKind =
    preferred && seed % 3 !== 0
      ? preferred
      : (["margin", "reserve", "budget"] as const)[seed % 3];
  const questions = [
    exercise(exerciseKind, 2 + (seed % 11), 50 + (seed % 950), seed),
  ];
  const count = weekly ? 4 : Number(prefs.minutes || 20) >= 30 ? 2 : 1;
  const choices = [...new Set([review, next.id, ...completed])];
  for (let i = 0; i < Math.min(choices.length, count); i++) {
    const base = createLesson(
      choices[i],
      (seed % 1000) + i,
      prefs.level === "Confident" ? 2 : 0,
    );
    questions.push({
      prompt: base.scenario,
      choices: base.choices,
      correct: base.correct,
      reason: base.reason,
    });
  }
  return {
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
    minutes: Number(prefs.minutes || 20),
    level: prefs.level || "Beginner",
    objective: next.id,
    review,
    company: company.symbol,
    economicActivity: marketEvent(
      Date.parse(day + "T12:00:00Z") / 60000 + (seed % 1440),
    )[1],
    source: "Offline curriculum studio",
    lesson: next.reference,
    revision: objective(review).reference,
    challenge: `Study ${company.name} in the simulated exchange. ${["Compare its price range with another company in the same sector or a different sector.", "Explain how rising input costs could change its fictional earnings.", "Compare the highest and lowest prices on its recent chart. What can the range tell you?"][seed % 3]}`,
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
  if (existing) return { ...existing, prepared: false };
  const plan = await generate(tx, owner, day, prefs);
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
        minutes: plan.minutes,
        level: plan.level,
        weekly: plan.weekly,
      });
    const raw = await boundedCall(
      owner,
      "daily/" + owner + "/" + day,
      prompt,
      schema,
      provider,
    );
    if (raw) {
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
    return {
      ...p,
      questions: p.questions.map(({ prompt, choices }) => ({
        prompt,
        choices,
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
  const score = plan.questions.filter((q, i) => q.correct === picks[i]).length;
  const result = {
    score,
    total: picks.length,
    xp: score * 10,
    feedback: plan.questions.map(
      (q, i) => (q.correct === picks[i] ? "Correct. " : "Review. ") + q.reason,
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
