import { z } from "zod";
import { companies } from "./market";
import { checks } from "./checks";
import { examples } from "./examples";
import { objectives, worlds, dayIST } from "./curriculum";
import { randomInt, randomUUID, createHash } from "node:crypto";
import { DomainError, type Tx } from "./db";
import { lessonLevels, levelForScore, recordEvidence, type LessonLevel, type Mastery } from "./learning";
import { claimExercise, evidenceKey } from "./exercise-evidence";
import { learningContexts } from "./onboarding";
import { expertExercise } from "./advanced";
import { expertDecisions } from "./expert-decisions";
import { prerequisiteIds, teachingContrasts } from "./coach-topics";
export const lessonSchema = z
  .object({
    title: z.string().min(2).max(120),
    objective: z.string(),
    prerequisites: z.array(z.string()),
    minutes: z.number().int().positive(),
    explanation: z.string().max(2500),
    example: z.string().max(800),
    application: z.string().max(800),
    scenario: z.string().max(800),
    choices: z.array(z.string().max(400)).length(3),
    correct: z.number().int().min(0).max(2),
    reason: z.string().max(800),
    difficulty: z.enum(lessonLevels),
    summary: z.string().max(800),
    xp: z.number().int().nonnegative(),
    sources: z.array(z.string()),
  })
  .strict();
export type Lesson = z.infer<typeof lessonSchema>;
export type { Mastery } from "./learning";
export async function seed(tx: Tx) {
  const version = "curriculum-v3";
  const [existing] = await tx.rows("SELECT value FROM settings WHERE key=?", [
    version,
  ]);
  if (existing) return;
  for (const c of companies)
    await tx.run(
      "INSERT INTO companies VALUES(?,?,?,?) ON CONFLICT DO NOTHING",
      [c.symbol, c.name, c.sector, c.base],
    );
  for (const w of worlds)
    await tx.run("INSERT INTO worlds VALUES(?,?) ON CONFLICT DO NOTHING", [
      w.id,
      w.name,
    ]);
  for (const o of objectives)
    await tx.run(
      "INSERT INTO objectives VALUES(?,?,?,?) ON CONFLICT DO NOTHING",
      [o.id, o.world, o.title, o.reference],
    );
  await tx.run("INSERT INTO settings VALUES(?,?) ON CONFLICT DO NOTHING", [
    version,
    "seeded",
  ]);
}
const tasks = [
  [
    "An allowance is ₹A. Essentials cost ₹B. How much remains for other goals?",
    "Subtract expenses from income.",
  ],
  [
    "Your essential spending is ₹B per month. What reserve covers three months?",
    "Multiply one month of essentials by three.",
  ],
  [
    "Your account starts with ₹A. Two authorized UPI payments of ₹B each are debited. What remains?",
    "Record each debit once, then subtract both from the opening balance.",
  ],
  [
    "A loan requires twelve payments of ₹B. What is the total repayment before fees?",
    "Multiply the instalment by the number of payments.",
  ],
  [
    "A learner contributes ₹B every month for six months. How much principal was contributed?",
    "Investment contributions are separate from gains or losses.",
  ],
  [
    "A fictional business has 100 shares outstanding worth ₹B each. What is its market capitalization?",
    "Multiply price per share by shares outstanding.",
  ],
  [
    "A shop earns ₹A in sales and incurs ₹B in expenses. What profit does it record?",
    "Profit equals revenue less expenses.",
  ],
  [
    "A virtual fill costs ₹B per share. What is the gross cost of five shares before fees?",
    "Gross cost is execution price times quantity.",
  ],
  [
    "A simulated portfolio falls from ₹A to ₹{low}. What is its absolute drawdown in rupees?",
    "Subtract current value from the prior peak.",
  ],
  [
    "A basket of goods rises from ₹B to ₹{high}. How many more rupees does it cost?",
    "Compare the same basket across both price levels.",
  ],
  [
    "Fixed costs are ₹A. Contribution per sale is ₹100. How many sales cover fixed costs?",
    "Divide fixed cost by contribution and round up.",
  ],
  [
    "A learner saves ₹B monthly for a goal of ₹A. How many full months are needed assuming zero return?",
    "Divide the goal by monthly saving and round up.",
  ],
];
export function createLesson(
  id: string,
  variant: number,
  score: number,
  reference?: string,
  context?: string,
): Lesson {
  const o = objectives.find((a) => a.id === id);
  if (!o) throw new DomainError("Unknown learning objective");
  const w = worlds[o.world - 1],
    n = o.world - 1,
    A = 3000 + (variant % 13) * 500,
    B = 200 + (variant % 7) * 50;
  const result = [
    A - B,
    3 * B,
    A - 2 * B,
    12 * B,
    6 * B,
    100 * B,
    A - B,
    5 * B,
    B,
    50,
    Math.ceil(A / 100),
    Math.ceil(A / B),
  ][n];
  const numeric = tasks[n][0]
    .replaceAll("₹A", "₹" + A)
    .replaceAll("₹B", "₹" + B)
    .replace("{low}", String(A - B))
    .replace("{high}", String(B + 50));
  const numericTopics = [
    [1, 2],
    [1],
    [3],
    [0],
    [2],
    [3],
    [0],
    [4],
    [2],
    [1],
    [3],
    [0, 2],
  ];
  const conceptual = !numericTopics[n].includes(o.index) || variant % 2 === 1;
  const [question, right, alt1, alt2] = checks[n][o.index];
  let ans = conceptual ? right : String(result);
  let choices = conceptual
    ? [right, alt1, alt2]
    : [
        ans,
        String(result + Math.max(1, Math.round(result * 0.15))),
        String(Math.max(0, result - 1)),
      ];
  const difficulty = levelForScore(score);
  let scenario = conceptual ? question : numeric;
  let reason = conceptual
    ? reference || o.reference
    : tasks[n][1] + " The result is " + result + ".";
  const expert = difficulty === "Expert" ? expertExercise(id, A, B) : undefined;
  if (expert) {
    ans = String(expert.value);
    choices = [ans, String(expert.value + 25), String(Math.max(0, expert.value - 15))];
    scenario = expert.prompt;
    reason = expert.reason + " The result is " + ans + ".";
  } else if (difficulty === "Expert" && expertDecisions[id]) {
    const [prompt, correct, wrong, other, explanation] = expertDecisions[id];
    scenario = prompt;
    ans = correct;
    choices = [correct, wrong, other];
    reason = explanation;
  } else if (difficulty === "Mastery") {
    const related = (o.index + 1 + (variant % (w.topics.length - 1))) % w.topics.length;
    const [followUp, correct, incorrect] = checks[n][related];
    // Both conclusions must hold. Rotate the related concept between attempts.
    scenario = question + " Then consider this related decision. " + followUp;
    ans = right + " / " + correct;
    choices = [ans, alt1 + " / " + correct, right + " / " + incorrect];
    reason = (reference || o.reference) + " Related concept: " + objectives.find((item) =>
      item.world === o.world && item.index === related,
    )!.reference;
  }
  const shift = (variant + o.world + o.index) % 3;
  const rotated = [...choices.slice(shift), ...choices.slice(0, shift)];
  const settings = [
    ["a class trip budget", "a fictional school bookshop", "a family grocery plan"],
    ["a community event budget", "a fictional school enterprise", "saving for a group project"],
    ["a fictional first-pay budget", "a commute and savings plan", "a fictional seller with irregular income"],
    ["a fictional household budget", "a fictional small business", "planning for changing household expenses"],
  ];
  const contextIndex = learningContexts.findIndex((value) => value === context);
  const setting = settings[Math.max(0, contextIndex)][variant % 3];
  const approvedReference = reference || o.reference;
  const explanation = difficulty === "Foundation"
    ? (teachingContrasts[id]?.simple ?? approvedReference)
    : difficulty === "Expert"
      ? (teachingContrasts[id]?.advanced ?? approvedReference)
      : approvedReference;
  const applications = [
    "List the information you need, then explain one safe choice.",
    "Compare two possible choices. What would you give up by taking each one?",
    "Change one assumption and explain how it would affect your decision.",
  ];
  return lessonSchema.parse({
    title: o.title,
    objective: o.id,
    prerequisites: objectives.filter((item) => item.id === prerequisiteIds[id]).map((item) => item.title),
    minutes: difficulty === "Expert" ? 10 : score > 1 ? 8 : 5,
    explanation,
    example: examples[n][o.index],
    application:
      "Use the idea of " +
      o.title.toLowerCase() +
      " to explain a decision in " + setting + ". " +
      applications[variant % applications.length],
    scenario,
    choices: rotated,
    correct: rotated.indexOf(ans),
    reason,
    difficulty,
    summary: conceptual ? reference || o.reference : tasks[n][1],
    xp: 40,
    sources: ["MarketQuest Academy · " + w.name],
  });
}
export async function assign(tx: Tx, owner: string, objective: string, options?: { level?: LessonLevel; fresh?: boolean; previous?: string }) {
  const o = objectives.find((x) => x.id === objective);
  if (!o) throw new DomainError("Unknown objective");
  const [v] = await tx.rows<Mastery>("SELECT * FROM mastery WHERE owner=? AND objective=?", [owner, o.id]);
  const approved = await tx.rows<{ id: string; body: string }>(
    "SELECT id,body FROM lessons WHERE objective=? AND status='approved' AND source!='studio' ORDER BY id",
    [o.id],
  );
  const [p] = await tx.rows<{ preferences: string }>(
    "SELECT preferences FROM profiles WHERE id=?",
    [owner],
  );
  const prefs = JSON.parse(p.preferences);
  const requested = options?.level;
  const level = requested ?? levelForScore(v?.score ?? 0);
  const variant = options?.fresh ? randomInt(10000) : v?.attempts ?? 0;
  const difficultyScore = level === "Expert" ? 4 : lessonLevels.indexOf(level);
  let body = createLesson(
    o.id,
    variant,
    difficultyScore,
    undefined,
    prefs.context,
  );
  const [seen, previous] = await Promise.all([
    v?.attempts ? tx.rows<{ kind: string }>(
      "SELECT kind FROM activities WHERE owner=? AND kind LIKE ?",
      [owner, "evidence/" + o.id + "/%"],
    ) : [],
    options?.fresh && options.previous ? tx.rows<{ body: string }>(
      "SELECT lessons.body FROM lessons JOIN assignments ON assignments.lesson=lessons.id WHERE owner=? AND objective=? AND id=?",
      [owner, o.id, options.previous],
    ) : [],
  ]);
  if (seen.length || previous.length) {
    const answered = new Set(seen.map(({ kind }) => kind));
    const prior = previous[0] ? JSON.parse(previous[0].body) as Lesson : null;
    for (let step = 0; step < 12; step++) {
      const candidate = createLesson(o.id, variant + step, difficultyScore, undefined, prefs.context);
      if (candidate.application === prior?.application ||
          answered.has(evidenceKey(o.id, candidate.scenario, candidate.choices))) continue;
      body = candidate;
      break;
    }
  }
  const studioId = createHash("sha256")
    .update(JSON.stringify([body, v?.attempts ?? 0, dayIST()]))
    .digest("hex")
    .slice(0, 32);
  const selected = !requested && approved.length
    ? approved[(v?.attempts ?? 0) % approved.length]
    : null;
  const reviewed = selected
    ? lessonSchema.parse(JSON.parse(selected.body))
    : null;
  const lesson = reviewed
    ? {
        ...reviewed,
        scenario: body.scenario,
        choices: body.choices,
        correct: body.correct,
        reason: body.reason,
        difficulty: body.difficulty,
        objective: body.objective,
      }
    : body;
  const id = selected
    ? createHash("sha256")
        .update(selected.id + studioId)
        .digest("hex")
        .slice(0, 32)
    : studioId;
  await tx.run(
    "INSERT INTO lessons VALUES(?,?,'1','studio','approved',?) ON CONFLICT DO NOTHING",
    [id, o.id, JSON.stringify(lesson)],
  );
  await tx.run("INSERT INTO assignments VALUES(?,?,?) ON CONFLICT DO NOTHING", [
    owner,
    id,
    dayIST(),
  ]);
  const publicLesson = { ...lesson, correct: undefined, reason: undefined };
  return {
    id,
    source: selected ? "Reviewed AI cache" : "Offline learning studio",
    ...publicLesson,
  };
}
export async function lessonHint(tx: Tx, owner: string, id: string) {
  const [row] = await tx.rows<{ body: string }>(
    "SELECT body FROM lessons JOIN assignments ON assignments.lesson=lessons.id WHERE id=? AND owner=?",
    [id, owner],
  );
  if (!row) throw new DomainError("Lesson unavailable", 404);
  const lesson = lessonSchema.parse(JSON.parse(row.body));
  await tx.run("INSERT INTO activities VALUES(?,?,?) ON CONFLICT DO NOTHING", [
    owner, dayIST(), "hint/" + id,
  ]);
  return { example: lesson.example };
}
export async function answer(
  tx: Tx,
  owner: string,
  id: string,
  choice: number,
  award = true,
) {
  const [row] = await tx.rows<{ body: string }>(
    "SELECT body FROM lessons JOIN assignments ON assignments.lesson=lessons.id WHERE id=? AND owner=? AND status='approved'",
    [id, owner],
  );
  if (!row) throw new DomainError("Lesson unavailable", 404);
  const lesson = lessonSchema.parse(JSON.parse(row.body));
  const ok = choice === lesson.correct,
    day = dayIST();
  const [done] = await tx.rows(
    "SELECT id FROM attempts WHERE owner=? AND lesson=? AND correct=1",
    [owner, id],
  );
  if (done) return { ok, reason: lesson.reason, earned: 0 };
  const [m] = await tx.rows<Mastery>(
    "SELECT * FROM mastery WHERE owner=? AND objective=?",
    [owner, lesson.objective],
  );
  const [support] = await tx.rows(
    "SELECT id AS entry FROM attempts WHERE owner=? AND lesson=? UNION ALL SELECT kind AS entry FROM activities WHERE owner=? AND kind=?",
    [owner, id, owner, "hint/" + id],
  );
  await tx.run("INSERT INTO attempts VALUES(?,?,?,?,?)", [
    randomUUID(),
    owner,
    id,
    Number(ok),
    day,
  ]);
  const independent = await claimExercise(tx, owner, lesson.objective, lesson.scenario, lesson.choices);
  await recordEvidence(tx, owner, lesson.objective, {
    correct: ok, level: lesson.difficulty, assisted: Boolean(support), repeated: !independent,
  });
  let earned = 0;
  if (ok && award) {
    const event = "lesson/" + lesson.objective;
    const [prior] = await tx.rows(
      "SELECT event FROM xp WHERE owner=? AND event=?",
      [owner, event],
    );
    const revision = !!prior && !!m && m.review <= day && independent && !support;
    const key = revision ? "review/" + lesson.objective + "/" + day : event;
    if (!prior || revision) {
      const [setting] = await tx.rows<{ value: string }>(
        "SELECT value FROM settings WHERE key='lesson_xp'",
      );
      earned = revision ? 10 : Number(setting.value);
      await tx.run("INSERT INTO xp VALUES(?,?,?,?) ON CONFLICT DO NOTHING", [
        owner,
        key,
        earned,
        day,
      ]);
    }
  }
  if (ok) {
    await tx.run(
      "INSERT INTO activities VALUES(?,?,?) ON CONFLICT DO NOTHING",
      [owner, day, m && m.attempts ? "revision" : "lesson"],
    );
    if (earned > 0) {
      const [count] = await tx.rows<{ n: number }>(
        "SELECT COUNT(*) AS n FROM xp WHERE owner=? AND event LIKE 'lesson/%'",
        [owner],
      );
      if (Number(count.n) === 1)
        await tx.run(
          "INSERT INTO notices VALUES(?,?,?,?) ON CONFLICT DO NOTHING",
          [
            owner,
            "achievement",
            day,
            "First Financial Step earned. Your first objective is complete.",
          ],
        );
    }
  }
  return { ok, reason: lesson.reason, earned };
}
