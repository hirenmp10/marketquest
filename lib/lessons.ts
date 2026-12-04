import { z } from "zod";
import { companies } from "./market";
import { checks } from "./checks";
import { objectives, worlds, reviewDay, dayIST } from "./curriculum";
import { randomUUID, createHash } from "node:crypto";
import { DomainError, type Tx } from "./db";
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
    difficulty: z.enum(["Foundation", "Practice", "Mastery"]),
    summary: z.string().max(800),
    xp: z.number().int().nonnegative(),
    sources: z.array(z.string()),
  })
  .strict();
export type Lesson = z.infer<typeof lessonSchema>;
export type Mastery = {
  objective: string;
  score: number;
  attempts: number;
  review: string;
};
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
    "Two authorized UPI debits of ₹B leave an opening balance of ₹A. What remains?",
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
    [1, 2, 3],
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
  const ans = conceptual ? right : String(result);
  const choices = conceptual
    ? [right, alt1, alt2]
    : [
        ans,
        String(result + Math.max(1, Math.round(result * 0.15))),
        String(Math.max(0, result - 1)),
      ];
  const shift = (variant + o.world + o.index) % 3;
  const rotated = [...choices.slice(shift), ...choices.slice(0, shift)];
  return lessonSchema.parse({
    title: o.title,
    objective: o.id,
    prerequisites: o.index ? [w.topics[o.index - 1]] : [],
    minutes: score > 1 ? 8 : 6,
    explanation: reference || o.reference,
    example:
      numeric + " " + tasks[n][1] + " Here the result is " + result + ".",
    application:
      "Use the idea of " +
      o.title.toLowerCase() +
      " to explain one decision a student could face this week. Identify the cost, benefit or risk that matters.",
    scenario: conceptual ? question : numeric,
    choices: rotated,
    correct: rotated.indexOf(ans),
    reason: conceptual
      ? reference || o.reference
      : tasks[n][1] + " The result is " + result + ".",
    difficulty:
      score >= 2 ? "Mastery" : score === 1 ? "Practice" : "Foundation",
    summary: conceptual ? reference || o.reference : tasks[n][1],
    xp: 40,
    sources: ["MarketQuest Academy · " + w.name],
  });
}
export async function assign(tx: Tx, owner: string, objective: string) {
  const o = objectives.find((x) => x.id === objective);
  if (!o) throw new DomainError("Unknown objective");
  const m = await tx.rows<Mastery>("SELECT * FROM mastery WHERE owner=?", [
    owner,
  ]);
  const previous = objectives[objectives.indexOf(o) - 1];
  if (
    previous &&
    !(
      await tx.rows("SELECT event FROM xp WHERE owner=? AND event=?", [
        owner,
        "lesson/" + previous.id,
      ])
    ).length
  )
    throw new DomainError(
      "Complete the previous lesson to unlock this objective",
    );
  const v = m.find((x) => x.objective === o.id);
  const [ref] = await tx.rows<{ reference: string }>(
    "SELECT reference FROM objectives WHERE id=?",
    [o.id],
  );
  const approved = await tx.rows<{ id: string; body: string }>(
    "SELECT id,body FROM lessons WHERE objective=? AND status='approved' AND source!='studio' ORDER BY id",
    [o.id],
  );
  const [p] = await tx.rows<{ preferences: string }>(
    "SELECT preferences FROM profiles WHERE id=?",
    [owner],
  );
  const prefs = JSON.parse(p.preferences);
  const applied =
    prefs.assessment === "essentials" && prefs.level !== "Beginner" ? 1 : 0;
  const body = createLesson(
    o.id,
    (v?.attempts ?? 0) + applied,
    v?.score ?? (prefs.difficulty === "Challenge" ? 2 : prefs.difficulty === "Guided" ? 0 : applied),
    ref.reference,
  );
  const studioId = createHash("sha256")
    .update(JSON.stringify([body, v?.attempts ?? 0, dayIST()]))
    .digest("hex")
    .slice(0, 32);
  const selected = approved.length
    ? approved[(v?.attempts ?? 0) % approved.length]
    : null;
  const reviewed = selected
    ? lessonSchema.parse(JSON.parse(selected.body))
    : null;
  const lesson = reviewed
    ? {
        ...reviewed,
        ...(v
          ? {
              scenario: body.scenario,
              choices: body.choices,
              correct: body.correct,
              reason: body.reason,
              difficulty: body.difficulty,
            }
          : {}),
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
export async function answer(
  tx: Tx,
  owner: string,
  id: string,
  choice: number,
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
  if (done) return { ok: true, reason: lesson.reason, earned: 0 };
  const [m] = await tx.rows<Mastery>(
    "SELECT * FROM mastery WHERE owner=? AND objective=?",
    [owner, lesson.objective],
  );
  const score = Math.max(0, Math.min(4, (m?.score ?? 0) + (ok ? 1 : -1)));
  await tx.run("INSERT INTO attempts VALUES(?,?,?,?,?)", [
    randomUUID(),
    owner,
    id,
    Number(ok),
    day,
  ]);
  await tx.run(
    "INSERT INTO mastery VALUES(?,?,?,?,?) ON CONFLICT(owner,objective) DO UPDATE SET score=excluded.score,attempts=excluded.attempts,review=excluded.review",
    [owner, lesson.objective, score, (m?.attempts ?? 0) + 1, reviewDay(score)],
  );
  let earned = 0;
  if (ok) {
    const event = "lesson/" + lesson.objective;
    const [prior] = await tx.rows(
      "SELECT event FROM xp WHERE owner=? AND event=?",
      [owner, event],
    );
    const revision = !!prior && !!m && m.review <= day;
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
