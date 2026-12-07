import { z } from "zod";
import { dayIST, objectives } from "./curriculum";
import {
  prerequisiteIds,
  teachingContrasts,
  topicAliases,
} from "./coach-topics";
import { calculators, calculate } from "./finance";
import { DomainError, type Tx } from "./db";
import { lessonLevels, levelForScore, type Mastery } from "./learning";
import { answer, assign, createLesson, lessonSchema } from "./lessons";

export const coachActions = [
  "explain",
  "simpler",
  "example",
  "calculation",
  "compare",
  "practice",
  "harder",
  "revision",
] as const;
const objectiveId = z.string().regex(/^\d{1,2}-[1-6]$/);
export const coachQuestion = z.object({
  question: z.string().trim().min(2).max(600).optional(),
  action: z.enum(coachActions).optional(),
  topics: z.array(objectiveId).max(3).default([]),
  level: z.enum(lessonLevels).optional(),
  learning: z.boolean().default(false),
  portfolio: z.boolean().default(false),
  previous: z.string().max(32).optional(),
  variant: z.number().int().min(0).max(10000).default(0),
});
type Input = z.infer<typeof coachQuestion>;
type Topic = (typeof objectives)[number];

const normalize = (text: string) =>
  text
    .normalize("NFKD")
    .toLowerCase()
    .replace(/\b(?:e\.m\.i|s\.i\.p|u\.p\.i|e\.t\.f|c\.a\.g\.r)\.?\b/g, (word) =>
      word.replaceAll(".", ""),
    )
    .replace(/\b(?:and|versus|vs)\b/g, " ")
    .replace(/[^a-z0-9\s]/g, " ")
    .trim()
    .split(/\s+/)
    .filter(Boolean);

const index = objectives.map((topic) => ({
  topic,
  aliases: [
    topic.title,
    ...topicAliases[topic.world - 1][topic.index].split("|"),
  ].map(normalize),
}));

function near(word: string, alias: string) {
  if (word === alias) return true;
  if (
    Math.min(word.length, alias.length) < 5 ||
    Math.abs(word.length - alias.length) > 1 ||
    word[0] !== alias[0]
  )
    return false;
  let i = 0;
  while (i < Math.min(word.length, alias.length) && word[i] === alias[i]) i++;
  if (word.length === alias.length) {
    return (
      word.slice(i + 1) === alias.slice(i + 1) ||
      (word[i] === alias[i + 1] &&
        word[i + 1] === alias[i] &&
        word.slice(i + 2) === alias.slice(i + 2))
    );
  }
  return word.length > alias.length
    ? word.slice(i + 1) === alias.slice(i)
    : alias.slice(i + 1) === word.slice(i);
}

export function matchCoachTopics(question: string) {
  const words = normalize(question);
  return index
    .map(({ topic, aliases }) => {
      const matches = aliases
        .flatMap((alias) => {
          const offset = words.findIndex((_, start) => {
            const window = words.slice(start, start + alias.length);
            return (
              window.length === alias.length &&
              window.filter((token, i) => token !== alias[i]).length <= 1 &&
              window.every((token, i) => near(token, alias[i]))
            );
          });
          if (offset < 0) return [];
          const exact = alias.every((token, i) => token === words[offset + i]);
          return [
            {
              score: alias.length * 10 + (exact ? 4 : 0),
              start: offset,
              end: offset + alias.length,
            },
          ];
        })
        .sort((a, b) => b.score - a.score);
      return { topic, match: matches[0] };
    })
    .filter((entry) => entry.match)
    .sort((a, b) => b.match.score - a.match.score)
    .filter(
      ({ match }, i, ranked) =>
        !ranked
          .slice(0, i)
          .some(
            (other) =>
              (other.match.score > match.score ||
                other.match.end - other.match.start > 1) &&
              other.match.start <= match.start &&
              other.match.end >= match.end,
          ),
    );
}

const isFollowUp = (text: string) =>
  /^(?:can you |could you |please |so )?(?:why\s+(?:is|does|would)\s+(?:that|it|this)\b|what about\s+(?:that|it|this)\b|how does (?:that|it|this)\b|how (?:do|would) you calculate (?:that|it|this)\b|(?:show|give) (?:me )?another (?:worked )?example\b|explain (?:that|it|this|both|them)\b|compare (?:those|these|them|both)\b|more simply\b|quiz me\b|(?:a |give me a )?harder (?:one|question)\b)/i.test(
    text,
  );
const chosenIntention = (question: string): Input["action"] => {
  if (/\b(?:vs\.?|versus|differ(?:ence|s)?|compare)\b/i.test(question))
    return "compare";
  if (
    /\b(?:calculate|calculation|how much|worked|step by step|cagr)\b/i.test(
      question,
    )
  )
    return "calculation";
  if (/\b(?:simpler|simply|simplify|plain english)\b/i.test(question))
    return "simpler";
  if (/\b(?:example|illustration)\b/i.test(question)) return "example";
  if (/\b(?:expert|advanced|harder)\b/i.test(question)) return "harder";
  if (/\b(?:quiz|practice|practise|exercise|test me)\b/i.test(question))
    return "practice";
  if (/\b(?:revise|review|mistake|revision)\b/i.test(question))
    return "revision";
  return "explain";
};
const selectTopics = (ids: string[]) =>
  ids.flatMap((id) => objectives.find((item) => item.id === id) ?? []);

const rupees = (n: number) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2,
  }).format(n);

function worked(topic: Topic, question: string, variant: number) {
  const currency = [
    ...question.matchAll(/(?:₹|\brs\.?\s*|\binr\s*)\s*([\d,]+(?:\.\d+)?)/gi),
  ].map((m) => Number(m[1].replaceAll(",", "")));
  const rate = [...question.matchAll(/(-?[\d.]+)\s*%/g)].map((m) =>
    Number(m[1]),
  );
  const time = [...question.matchAll(/([\d.]+)\s*(years?|yrs?|months?)\b/gi)];
  const explicit = /\d/.test(question);
  if (/\b(?:cagr|compound annual growth rate)\b/i.test(question)) {
    const years = explicit ? Number(time[0]?.[1]) : 2;
    const [start, end] = explicit ? currency : [10000, 12100];
    if (
      explicit &&
      (currency.length !== 2 ||
        time.length !== 1 ||
        !/^(year|yr)/i.test(time[0]?.[2]) ||
        rate.length)
    )
      return "Give the starting value first, ending value second, and elapsed years. For example, ‘CAGR from ₹10,000 to ₹12,100 in 2 years’.";
    if (!(
      start > 0 &&
      end >= 0 &&
      years > 0 &&
      years <= 150 &&
      start <= 1e9 &&
      end <= 1e9
    ))
      return "Use a positive starting value, a nonnegative ending value and an elapsed time in years.";
    const annual = (end / start) ** (1 / years) - 1;
    const percent = Intl.NumberFormat("en-IN", {
      maximumFractionDigits: 2,
    }).format(annual * 100);
    return `1. Divide ${rupees(end)} by ${rupees(start)} to get the growth factor.\n2. Take the ${years}-year growth factor to the power of 1 ÷ ${years}.\n3. Subtract 1 and convert to a percentage. CAGR is ${percent}%. This annualizes an outcome with no intermediate cash flows.`;
  }
  const calculationTopics: Record<string, string> = {
    "2-3": "Simple interest",
    "2-4": "Compound interest",
    "2-5": "Inflation",
    "4-1": "EMI calculator",
  };
  const calculatorName = calculationTopics[topic.id];
  if (!calculatorName)
    return explicit
      ? "I don’t have a verified calculator for those inputs here. I can show a curriculum example or open the relevant Academy lesson."
      : createLesson(topic.id, variant, 0).example;

  const isEMI = calculatorName === "EMI calculator";
  const principal = explicit ? currency[0] : 10000 + (variant % 4) * 1000;
  const annual = explicit ? rate[0] : 6;
  const duration = explicit ? Number(time[0]?.[1]) : isEMI ? 12 : 2;
  const yearUnit = /^(year|yr)/i.test(time[0]?.[2]);
  const monthUnit = /^month/i.test(time[0]?.[2]);
  if (
    explicit &&
    (currency.length !== 1 ||
      rate.length !== 1 ||
      time.length !== 1 ||
      (isEMI ? !monthUnit && !yearUnit : !yearUnit))
  ) {
    return isEMI
      ? "Give one principal, one annual rate and a duration in months or years, such as ₹10,000 at 6% for 12 months."
      : "Give one rupee amount, one annual rate and a duration in years, such as ₹10,000 at 6% for 2 years.";
  }
  if (/\b(?:monthly|quarterly|continuously|daily)\s+compound/i.test(question))
    return "This coach calculation assumes annual compounding. I can explain the idea or calculate an annual example.";
  const periods = isEMI && yearUnit ? duration * 12 : duration;
  if (
    !Number.isInteger(periods) ||
    periods < 1 ||
    periods > (isEMI ? 1200 : 150)
  )
    return "Enter a positive whole number of periods for this example.";
  const calc = calculators.find((item) => item.name === calculatorName)!;
  const amount = calculate(calc, [principal, annual, periods]);
  if (amount === null)
    return "I can’t calculate a supported result for those values. Check the amount, rate and term.";
  if (isEMI)
    return `1. Divide the annual ${annual}% rate by 12 to get the monthly percentage rate.\n2. Use the monthly rate and ${periods} payments to amortize ${rupees(principal)}.\n3. The instalment is ${rupees(amount)} per month and total repayment is about ${rupees(amount * periods)}. This assumes a fixed reducing-balance rate and excludes fees.`;
  if (calculatorName === "Simple interest")
    return `1. Convert ${annual}% to ${annual / 100}.\n2. Multiply ${rupees(principal)} × ${annual / 100} × ${periods} years.\n3. Interest is ${rupees(amount)}. Add it to the original amount for ${rupees(principal + amount)} in total.`;
  return `1. Convert ${annual}% to ${annual / 100}.\n2. Apply the annual factor ${1 + annual / 100} to ${rupees(principal)} for ${periods} years.\n3. The ${calculatorName === "Inflation" ? "future price of the same basket" : "ending balance before any taxes or fees"} is ${rupees(amount)}.`;
}

export async function coach(tx: Tx, owner: string, data: Input) {
  const question = data.question ?? "";
  const intent = data.action ?? chosenIntention(question);
  const prior = selectTopics(data.topics);
  const advice =
    /\b(?:which|what|best)\b.{0,40}\b(?:stock|shares?|fund|crypto)\b.{0,23}\b(?:buy|sell|invest)\b|\bshould i \b(?:buy|sell|invest)\b|\b(?:guaranteed returns?|stock tips|today.s price|current share price)\b/i;
  if (advice.test(question))
    return {
      text: "I can explain the concepts behind a decision or use a fictional example. For a real investment recommendation, speak to a registered adviser.",
      topics: [],
      suggestions: [],
    };
  const matches = matchCoachTopics(question);
  let topics = matches.map(({ topic }) => topic).slice(0, 3);
  if (!topics.length && (data.action || isFollowUp(question))) topics = prior;
  if (intent === "compare" && topics.length === 1 && isFollowUp(question)) {
    topics = [
      ...topics,
      ...prior.filter((item) => item.id !== topics[0].id),
    ].slice(0, 3);
  }

  const [mastery, profile, mistakes] = data.learning
    ? await Promise.all([
        tx.rows<Mastery>(
          "SELECT objective,score,attempts,review FROM mastery WHERE owner=?",
          [owner],
        ),
        tx.rows<{ preferences: string }>(
          "SELECT preferences FROM profiles WHERE id=?",
          [owner],
        ),
        tx.rows<{ kind: string }>(
          "SELECT kind FROM activities WHERE owner=? AND kind LIKE 'miss/%' AND day>=? ORDER BY day DESC,kind LIMIT 5",
          [owner, dayIST(new Date(Date.now() - 7 * 86400000))],
        ),
      ])
    : [[], [], []];
  const preferences = JSON.parse(profile[0]?.preferences ?? "{}") as Record<
    string,
    string
  >;
  if (!topics.length && intent === "revision" && data.learning) {
    const due = [...mastery]
      .filter((item) => item.review <= dayIST())
      .sort((a, b) => a.review.localeCompare(b.review) || a.score - b.score)[0];
    if (mistakes.length) topics = selectTopics([mistakes[0].kind.slice(5)]);
    else if (due) topics = selectTopics([due.objective]);
    else
      return {
        text: "No topic is due for revision today. Name a topic to practise, or open Learn for the next lesson.",
        topics: [],
        suggestions: [],
      };
  }
  const inTopicComparison: Record<string, string> = {
    "3-3":
      "A fixed deposit begins with one lump sum. A recurring deposit builds through instalments. Compare cash-flow dates and early exit terms along with the annual rate.",
    "5-4":
      "Both products can track the same index. An exchange-traded fund trades during the session at a market price that can differ from its asset value. A conventional index mutual fund typically deals at the applicable net asset value. Compare total costs and tracking, as both face market risk.",
    "7-1":
      "Gross profit is revenue less direct cost of sales. Net profit also reflects other costs and applicable items. For either margin, divide the relevant profit by the same revenue and multiply by 100.",
    "8-1":
      "A market order seeks the best available execution with price uncertainty. A limit order controls the highest buy or lowest sell price and may go unfilled.",
  };
  const comparison =
    intent === "compare" &&
    topics.length === 1 &&
    inTopicComparison[topics[0].id];
  if (
    (intent !== "compare" && topics.length > 1 && !data.action) ||
    (intent === "compare" && topics.length < 2 && !comparison)
  ) {
    return {
      text:
        intent === "compare"
          ? "Which two concepts should I compare? Try ‘simple interest vs compound interest’."
          : "Which concept would you like to start with?",
      topics: topics.map((topic) => topic.id),
      suggestions: topics.map(({ id, title }) => ({ id, title })),
    };
  }
  if (!topics.length) {
    const interest = /\binterest\b/i.test(question);
    const suggestions = interest
      ? selectTopics(["2-3", "2-4", "4-2"])
      : /\binvest\w*\b/i.test(question)
        ? selectTopics(["5-1", "5-3", "9-1"])
        : [];
    return {
      text: suggestions.length
        ? "That can mean several things. Choose the concept you want to explore."
        : "That question is outside the reviewed curriculum I can answer reliably. Try a specific topic such as UPI, EMI, budgeting or compound interest.",
      topics: [],
      suggestions: suggestions.map(({ id, title }) => ({ id, title })),
    };
  }
  const topic = topics[0];
  const skill = mastery.find((item) => item.objective === topic.id);
  const level =
    data.level ??
    (intent === "simpler"
      ? "Foundation"
      : intent === "harder"
        ? "Expert"
        : levelForScore(skill?.score ?? 0));
  const score = level === "Expert" ? 4 : lessonLevels.indexOf(level);
  const material = createLesson(
    topic.id,
    data.variant,
    score,
    undefined,
    preferences.context,
  );
  const prerequisite = selectTopics([prerequisiteIds[topic.id]])[0];
  const contrast = teachingContrasts[topic.id];
  const foundation = contrast?.simple ?? topic.reference;
  const explanation =
    level === "Foundation"
      ? foundation
      : level === "Practice"
        ? topic.reference + "\n\nExample · " + material.example
        : (contrast?.advanced ??
          topic.reference + "\n\nApply it · " + material.application);
  let text = explanation;
  if (intent === "calculation" || /\bcagr\b/i.test(question))
    text = worked(topic, question, data.variant);
  else if (intent === "example") {
    const hasWorkedNumbers = ["2-3", "2-4", "2-5", "4-1"].includes(topic.id);
    text =
      (data.action && data.variant && hasWorkedNumbers
        ? worked(topic, "", data.variant)
        : material.example) +
      "\n\n" +
      material.application;
  } else if (intent === "compare")
    text =
      comparison ||
      (topics.some((item) => item.id === "5-4") &&
      topics.some((item) => item.id === "5-3")
        ? inTopicComparison["5-4"] +
          " A SIP is a schedule for contributing. Check which product and dealing terms the schedule uses."
        : topics
            .map((item) => item.title + " · " + item.reference)
            .join("\n\n"));
  else if (intent === "revision")
    text =
      (mistakes.some((entry) => entry.kind === "miss/" + topic.id)
        ? "A recent answer suggests you should revisit this topic. "
        : skill?.review && skill.review <= dayIST()
          ? "This topic is due for recall practice. "
          : "Refresh the central idea, then check it without hints. ") +
      foundation;

  if (data.portfolio && topic.id === "9-1") {
    const [balance] = await tx.rows<{ holdings: number; sectors: number }>(
      "SELECT COUNT(*) AS holdings, COUNT(DISTINCT companies.sector) AS sectors FROM holdings JOIN companies USING(symbol) WHERE owner=? AND qty>0",
      [owner],
    );
    text += `\n\nYour fictional portfolio holds ${balance.holdings} companies across ${balance.sectors} sectors. Sector count alone cannot measure how concentrated the weights or risks are.`;
  }
  const practice =
    intent === "practice" || (intent === "harder" && data.action)
      ? await assign(tx, owner, topic.id, {
          level,
          fresh: true,
          previous: data.previous,
        })
      : undefined;
  return {
    text: practice
      ? "Try this independently first. After you answer, we’ll review the reasoning."
      : text,
    title: topic.title,
    topics: topics.map((item) => item.id),
    suggestions: [],
    level,
    recommendation:
      prerequisite &&
      (mastery.find((item) => item.objective === prerequisite.id)?.score ?? 0) <
        2
        ? { id: prerequisite.id, title: prerequisite.title }
        : undefined,
    minutes: Math.min(
      Number(preferences.minutes) || material.minutes,
      material.minutes,
    ),
    practice,
  };
}

export const coachSubmission = z.object({
  id: z.string().regex(/^[0-9a-f]{32}$/),
  choice: z.number().int().min(0).max(2),
});

export async function coachFeedback(
  tx: Tx,
  owner: string,
  id: string,
  choice: number,
) {
  const [assignment] = await tx.rows<{ body: string }>(
    "SELECT body FROM lessons JOIN assignments ON assignments.lesson=lessons.id WHERE id=? AND owner=?",
    [id, owner],
  );
  if (!assignment) throw new DomainError("Practice is unavailable.", 404);
  const material = lessonSchema.parse(JSON.parse(assignment.body));
  const result = await answer(tx, owner, id, choice, false);
  return {
    ...result,
    chosen: material.choices[choice],
    correctAnswer: material.choices[material.correct],
  };
}
