import { exchangeSnapshot } from "./economy";
import { marketRules } from "./trading";
import { companies, money, tickNow } from "./market";
import { z } from "zod";
import { dayIST, objectives } from "./curriculum";
import {
  prerequisiteIds,
  reviewedCoachAnswers,
  teachingContrasts,
  topicAliases,
} from "./coach-topics";
import { calculators, calculate } from "./finance";
import { DomainError, type Tx } from "./db";
import { lessonLevels, levelForScore, recommendObjective, type Mastery } from "./learning";
import { answer, assign, createLesson, lessonSchema, practiceCorrection } from "./lessons";
import { pathExplanation, teachingPaths, type TeachingPath } from "./coach-paths";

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
const interestContext = z.object({
  objective: z.enum(["2-3", "2-4"]),
  principal: z.number().nonnegative().max(1e9),
  annual: z.number().nonnegative().max(1e9),
  years: z.number().int().min(1).max(150),
});
export type InterestContext = z.infer<typeof interestContext>;
export const coachQuestion = z.object({
  question: z.string().trim().min(2).max(600).optional(),
  action: z.enum(coachActions).optional(),
  topics: z.array(objectiveId).max(3).default([]),
  level: z.enum(lessonLevels).optional(),
  contextLevel: z.enum(lessonLevels).optional(),
  calculation: interestContext.optional(),
  learning: z.boolean().default(false),
  portfolio: z.boolean().default(false),
  path: z.enum(["stocks", "investing", "business"]).optional(),
  pathExample: z.number().int().min(0).max(2).optional(),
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
  /^(?:can you |could you |please |so )?(?:why\s+(?:is|does|would)\s+(?:that|it|this)\b|what about\s+(?:that|it|this)\b|how does (?:that|it|this)\b|how (?:do|would) you calculate (?:that|it|this)\b|(?:show|give) (?:me )?another (?:worked )?example\b|explain (?:that|it|this|both|them)\b|compare (?:those|these|them|both)\b|more simply\b|quiz me\b|(?:(?:show|give) me (?:an? )?|an? )?(?:harder|advanced|expert) (?:one|question|exercise)\b)/i.test(
    text,
  );
const exampleRequest = /\b(?:another|other|different|practical|real[- ]life|one more|an?) (?:worked )?example\b|\b(?:with|show|give|share|tell)\b.{0,18}\bexamples?\b/i;
const simplerRequest = /\b(?:simpler|simply|simplify|plain english|differently|easier words|in simple words|did not understand|didn['’]?t understand|don['’]?t understand|didn['’]?t get (?:it|that))\b/i;
const nextRequest = /\b(?:what should i (?:learn|study|do) next|where (?:do i go|should i go) next|next (?:lesson|topic)|what next)\b/i;
const guidedRequest = /\b(?:step[- ]by[- ]step|from (?:the )?basics)\b/i;

function teachingPath(question: string, matches: ReturnType<typeof matchCoachTopics>): TeachingPath | undefined {
  const words = normalize(question);
  const has = (...aliases: string[]) => words.some((word) => aliases.some((alias) => near(word, alias)));
  const learning = /\b(?:want|learn|understand|teach|explain|how|what|start|grow|scale|basics|meaning|guide|begin)\b/i.test(question);
  if (!learning && words.length > 2) return;
  if (/\b(?:recipe|chicken|vegetable|broth|stock photos?|stock images?|share (?:a |my |the )?(?:link|file|photo|screen))\b/i.test(question)) return;
  if (has("business", "buisness", "businesses", "entrepreneurship") &&
      (!matches.length || matches.every(({ topic }) => topic.id === "11-1"))) return "business";
  if (has("stock", "stocks", "share", "shares") &&
      (!matches.length || matches.every(({ topic }) => topic.id === "6-1"))) return "stocks";
  if (has("investing", "investment", "investments") &&
      (!matches.length || matches.every(({ topic }) => topic.id === "5-1"))) return "investing";
}

const chosenIntention = (question: string): Input["action"] => {
  if (exampleRequest.test(question)) return "example";
  if (simplerRequest.test(question)) return "simpler";
  if (/\b(?:vs\.?|versus|differ(?:ent|ence|s)?|compare|the same as)\b/i.test(question))
    return "compare";
  if (/\b(?:expert|advanced|harder)\b.*\b(?:quiz|question|exercise|problem|challenge)\b/i.test(question))
    return "harder";
  if (/\b(?:explain|how does)\b/i.test(question) && /\b(?:example|illustration)\b/i.test(question))
    return "example";
  if (/\d/.test(question) && /\bwhat (?:is|will|would) (?:the |my )?(?:interest|balance|ending|total|amount|emi|monthly payment)\b|\bwhat happens to\b.*\bpurchasing power\b/i.test(question))
    return "calculation";
  if (
    /\b(?:calculate|calculation|how much|worked|cagr)\b/i.test(
      question,
    )
  )
    return "calculation";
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

const currencyPattern = "(?:₹|\\brs\\.?\\s*|\\binr\\s*)\\s*(-?[\\d,]+(?:\\.\\d+)?)";
const currencyAmounts = (question: string) =>
  [...question.matchAll(new RegExp(currencyPattern + "|\\b(-?[\\d,]+(?:\\.\\d+)?)\\s+rupees?\\b", "gi"))]
    .map((match) => Number((match[1] ?? match[2]).replaceAll(",", "")));
const durationWords = ["one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve"];
const durationPattern = new RegExp(`(-?\\d+(?:\\.\\d+)?|\\b(?:${durationWords.join("|")}))\\s*(years?|yrs?|months?)\\b`, "gi");
const durationNumber = (value?: string) => value &&
  (Number(value) || durationWords.indexOf(value.toLowerCase()) + 1);

function changedInterest(question: string, previous: InterestContext) {
  const match = question.trim().match(/^(?:what (?:about|if)|(?:change|try|use))\s+(.+?)[?.!]*$/i);
  if (!match) return null;
  const input = match[1].replace(/^(?:(?:the )?(?:term|rate|principal|amount)\s+(?:is|were|to|of)\s+|(?:for|at)\s+)/i, "");
  const rate = input.match(/^(-?\d+(?:\.\d+)?)\s*%(?:\s+(?:annually|per year))?$/i);
  if (rate) return { ...previous, annual: Number(rate[1]) };
  const term = [...input.matchAll(durationPattern)];
  if (term.length === 1 && term[0][0] === input && /^(year|yr)/i.test(term[0][2]))
    return { ...previous, years: Number(durationNumber(term[0][1])) };
  const amounts = currencyAmounts(input);
  if (amounts.length === 1 && /^(?:₹|rs\.?\s*|inr\s*)\s*-?[\d,.]+$|^-?[\d,.]+\s+rupees?$/i.test(input))
    return { ...previous, principal: amounts[0] };
  return null;
}

function interestTable(calc: InterestContext) {
  const compound = calc.objective === "2-4";
  return {
    caption: `First ${Math.min(calc.years, 4)} years before taxes and fees`,
    headings: ["Year", "Opening balance", "Interest", "Ending balance"],
    rows: Array.from({ length: Math.min(calc.years, 4) }, (_, step) => {
      const growth = calc.annual / 100;
      const opening = compound
        ? calc.principal * (1 + growth) ** step
        : calc.principal * (1 + growth * step);
      const interest = (compound ? opening : calc.principal) * growth;
      return [String(step + 1), rupees(opening), rupees(interest), rupees(opening + interest)];
    }),
  };
}

function worked(topic: Topic, question: string, variant: number, capture?: (calculation: InterestContext) => void) {
  const currency = currencyAmounts(question);
  const rate = [...question.matchAll(/(-?[\d.]+)\s*%/g)].map((m) =>
    Number(m[1]),
  );
  const time = [...question.matchAll(durationPattern)];
  const explicit = /\d/.test(question);
  if (/\b(?:cagr|compound annual growth rate)\b/i.test(question)) {
    const years = explicit ? Number(durationNumber(time[0]?.[1])) : 2;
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
  const feeName = "(?:one[- ]time |upfront )?(?:processing )?fee";
  const feeText = question.match(new RegExp(`\\b${feeName}(?: of| is|:)?\\s*${currencyPattern}|${currencyPattern}\\s*${feeName}\\b`, "i"));
  const fee = feeText ? Number((feeText[1] ?? feeText[2]).replaceAll(",", "")) : 0;
  const mentionsFees = /\b(?:fees?|charges?)\b/i.test(question);
  const excludesFees = /\b(?:no|ignore|without|exclude|excluding|before)\s+(?:any\s+)?(?:fees?|charges?)\b/i.test(question);
  if (mentionsFees && !excludesFees && (!isEMI || !feeText || fee < 0 || fee > 1e9 ||
      /\b(?:financed|added to the loan|rolled into|per month|monthly fees?|every month|deducted|at (?:the )?end)\b/i.test(question))) {
    return isEMI
      ? "I can include one fee paid separately at the start. Provide the fee in rupees and say if it is added to the loan or paid separately."
      : "I can calculate the gross result before fees or taxes. The net result depends on the amount and when a fee is charged.";
  }
  const amounts = feeText && isEMI ? currencyAmounts(question.replace(feeText[0], "")) : currency;
  const principal = explicit ? amounts[0] : 10000 + (variant % 4) * 1000;
  const annual = explicit ? rate[0] : 6;
  const duration = explicit ? Number(durationNumber(time[0]?.[1])) : isEMI ? 12 : 2;
  const yearUnit = /^(year|yr)/i.test(time[0]?.[2]);
  const monthUnit = /^month/i.test(time[0]?.[2]);
  if (
    explicit &&
    (amounts.length !== 1 ||
      rate.length !== 1 ||
      time.length !== 1 ||
      (isEMI ? !monthUnit && !yearUnit : !yearUnit))
  ) {
    return isEMI
      ? "Give one principal, one annual rate and a duration in months or years, such as ₹10,000 at 6% for 12 months."
      : "Give one rupee amount, one annual rate and a duration in years, such as ₹10,000 at 6% for 2 years.";
  }
  if (/\b(?:monthly|quarterly|daily|weekly)\s+(?:rate|interest|inflation)\b|%\s*(?:per|each)\s*(?:month|quarter|day|week)\b/i.test(question))
    return "Give the annual rate for this calculation. A rate per month or quarter uses a different assumption.";
  if (calculatorName === "Compound interest" &&
      /\b(?:(?:monthly|quarterly|continuously|daily|weekly)\s+compound\w*|compound\w*\s+(?:monthly|quarterly|continuously|daily|weekly))\b/i.test(question))
    return "This calculation supports annual compounding. I can explain compounding at other intervals or calculate an annual example.";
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
  if (topic.id === "2-3" || topic.id === "2-4")
    capture?.({ objective: topic.id, principal, annual, years: periods });
  if (isEMI) {
    const instalments = amount * periods;
    const interest = Math.max(0, instalments - principal);
    const cost = feeText && !excludesFees
      ? `Upfront fee paid separately: ${rupees(fee)}. Total paid including the fee: ${rupees(instalments + fee)}. Borrowing cost above the principal: ${rupees(interest + fee)}.`
      : `Borrowing cost above the principal: ${rupees(interest)} before fees.`;
    return `Loan principal: ${rupees(principal)}. At ${annual}% annually, divide the annual rate by 12 for the monthly rate. Spread repayment over ${periods} monthly instalments of about ${rupees(amount)}.\n\nTotal interest: ${rupees(interest)}. Total of instalments: ${rupees(instalments)}. ${cost}\n\nThis example assumes a fixed reducing-balance rate and rounds displayed amounts to paise.`;
  }
  if (calculatorName === "Simple interest")
    return `Principal: ${rupees(principal)}. The same principal earns interest each year.\n\nInterest earned: ${rupees(principal)} × ${annual / 100} × ${periods} = ${rupees(amount)}.\nEnding balance before taxes or fees: ${rupees(principal + amount)}.`;
  if (calculatorName === "Inflation") {
    const factor = (1 + annual / 100) ** periods;
    if (/\b(?:purchasing power|what .{0,35} worth|today.s rupees)\b/i.test(question))
      return `Divide the unchanged sum of ${rupees(principal)} by the price growth factor (1 + ${annual / 100})^${periods}. Its purchasing power after ${periods} years is about ${rupees(principal / factor)} in today’s rupees.`;
    return `A basket that costs ${rupees(principal)} today rises in price by ${annual}% each year. Multiply today’s price by (1 + ${annual / 100})^${periods}. The same basket costs about ${rupees(amount)} after ${periods} years, an increase of ${rupees(amount - principal)}.`;
  }
  return `Principal: ${rupees(principal)}. Each year, multiply the entire balance by ${1 + annual / 100}, including any interest already earned.\n\nAfter ${periods} years, ${rupees(principal)} × ${1 + annual / 100}^${periods} = ${rupees(amount)}.\nInterest earned: ${rupees(amount)} − ${rupees(principal)} = ${rupees(amount - principal)}.\nEnding balance before taxes or fees: ${rupees(amount)}.`;
}

export async function coach(tx: Tx, owner: string, data: Input) {
  const question = data.question ?? "";
  const carry = data.calculation && data.calculation.objective === data.topics[0]
    ? data.calculation : undefined;
  const revised = carry && changedInterest(question, carry);
  const intent = data.action ?? (revised || (guidedRequest.test(question) && (/\d/.test(question) ||
    (carry && !matchCoachTopics(question).length))) ? "calculation" : chosenIntention(question));
  const followUp = Boolean(data.action || revised || isFollowUp(question) || exampleRequest.test(question) ||
    simplerRequest.test(question) || guidedRequest.test(question) || nextRequest.test(question));
  const prior = selectTopics(data.topics);
  const advice =
    /\b(?:which|what|best)\b.{0,40}\b(?:stock|shares?|fund|crypto)\b.{0,23}\b(?:buy|sell|invest)\b|\bshould i \b(?:buy|sell|invest)\b|\b(?:guaranteed returns?|stock tips|today.s price|current share price)\b/i;
  if (advice.test(question))
    return {
      text: "In this fictional market, compare cash flow with reported profit, debt with borrowing costs, and the price with several possible outcomes. Check concentration, fees and the loss you could bear. I cannot give a buy or sell signal. For a real investment recommendation, speak to a registered adviser.",
      topics: [],
      suggestions: [],
    };
  const company=companies.find(c=>new RegExp("\\b"+c.symbol+"\\b","i").test(question)||question.toLowerCase().includes(c.name.toLowerCase()));
  if (/\b(?:why|explain)\b/i.test(question) && /\b(?:mov(?:e|ed|ement)|chang(?:e|ed)|rise|rose|fall|fell|drop|dropped|jump|jumped)\b/i.test(question) && (company || /\b(?:share|stock|quote)\b/i.test(question))) {
    if(!company) return {text:"Which fictional company? Include its symbol, for example ‘Why did PRSM move?’",topics:[],suggestions:[]};
    const rules=await marketRules(tx);
    const quote=exchangeSnapshot(tickNow(),rules).find(q=>q.symbol===company.symbol)!;
    const report=quote.report;
    if(report) return {
      title:company.name+" · fictional market",topics:["7-3"],level:data.level??"Foundation" as const,suggestions:[],
      text:"Fictional market · Virtual ₹ only. "+company.symbol+" changed "+quote.change.toFixed(2)+"% over 60 simulated minutes. The latest announcement was “"+report.headline+"”. Profit after interest was "+money(report.profit-report.interest)+" versus "+money(report.expected)+" expected. The announcement may already have been reflected in the price. Sector demand, sentiment and independent shocks also affect the quote. A single move cannot prove its cause or forecast the next one.",
      pathLinks:[{id:"7-3",title:"Income and cash flow"},{id:"9-3",title:"Drawdown and volatility"}]
    };
  }
  const matches = matchCoachTopics(question);
  const reviewed = intent === "explain" || intent === "compare"
    ? reviewedCoachAnswers.find(([pattern]) => pattern.test(question))
    : undefined;
  let topics = reviewed ? selectTopics([reviewed[1]]) : matches.map(({ topic }) => topic).slice(0, 3);
  if (/\b(?:current|live|today.?s)\b.{0,32}\b(?:share|stock|price|quote)s?\b/i.test(question))
    return { text: "I can explain how a fictional quote works. I cannot provide live market prices.", topics: [], suggestions: [] };
  if (/\bmy (?:fictional |virtual )?portfolio\b/i.test(question) && /\b(?:costs?|fees?|concentration|risk|diversif\w*)\b/i.test(question)) {
    topics = selectTopics(["9-1"]);
    if (!data.portfolio) return {text:"To review concentration and costs, enable the virtual portfolio summary in Difficulty and privacy. You can also compare sector weights and execution fees yourself in Portfolio & orders.",topics:[],suggestions:[]};
  }
  const requestedPath = !data.action && !reviewed && ["explain", "example", "simpler"].includes(intent ?? "")
    ? teachingPath(question, matches) : undefined;
  const savedPath = data.path && teachingPaths[data.path].lessons[0] === prior[0]?.id ? data.path : undefined;
  const path = requestedPath ?? (!matches.length && followUp ? savedPath : undefined);
  if (path) topics = selectTopics([teachingPaths[path].lessons[0]]);
  if (!topics.length && followUp) topics = prior;
  if (intent === "compare" && topics.length === 1 && isFollowUp(question)) {
    topics = [
      ...topics,
      ...prior.filter((item) => item.id !== topics[0].id),
    ].slice(0, 3);
  }

  const [mastery, profile, mistakes, completed] = data.learning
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
        nextRequest.test(question)
          ? tx.rows<{ objective: string }>("SELECT DISTINCT SUBSTR(event,8) AS objective FROM xp WHERE owner=? AND event LIKE 'lesson/%'", [owner])
          : [],
      ])
    : [[], [], [], []];
  const preferences = JSON.parse(profile[0]?.preferences ?? "{}") as Record<
    string,
    string
  >;
  if (nextRequest.test(question)) {
    const sequence = path ? selectTopics(teachingPaths[path].lessons) : [];
    const next = data.learning
      ? recommendObjective(mastery, completed.map(({ objective }) => objective), preferences.goal, preferences.placement)
      : sequence[1] ?? (prior[0] && objectives.find((topic) => topic.world === prior[0].world && topic.index === prior[0].index + 1)) ?? objectives[0];
    return {
      text: `Try ${next.title} next. ${next.reference}`,
      topics: prior.map(({ id }) => id),
      pathLinks: [{ id: next.id, title: next.title }],
      suggestions: [],
    };
  }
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
    (intent === "compare" && topics.length < 2 && !comparison && !reviewed)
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
        : followUp
          ? "Which topic would you like me to explain? Try shares, compound interest, or how to start a small business."
          : "That question is outside the reviewed curriculum I can answer reliably. Try a specific topic such as UPI, EMI, budgeting or compound interest.",
      topics: [],
      suggestions: suggestions.map(({ id, title }) => ({ id, title })),
    };
  }
  const topic = topics[0];
  const skill = mastery.find((item) => item.objective === topic.id);
  const sameTopic = prior[0]?.id === topic.id;
  const contextLevel = sameTopic ? data.contextLevel : undefined;
  const automatic = levelForScore(skill?.score ?? 0);
  const higher = lessonLevels[Math.min(lessonLevels.indexOf(contextLevel ?? automatic) + 1, lessonLevels.length - 1)];
  let level = data.level ?? contextLevel ?? automatic;
  if (intent === "simpler") level = "Foundation";
  else if (intent === "harder") {
    level = /\b(?:expert|advanced)\b/i.test(question) ? "Expert" : higher;
  }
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
        ? topic.reference
        : (contrast?.advanced ??
          topic.reference + "\n\nApply it · " + material.application);
  let text = explanation;
  const example: { calculation?: InterestContext } = {};
  let pathExample: number | undefined;
  const capture = (values: InterestContext) => { example.calculation = values; };
  if (reviewed) text = reviewed[2];
  else if (intent === "calculation" || /\bcagr\b/i.test(question)) {
    const values = revised || (carry && carry.objective === topic.id && !/\d/.test(question) ? carry : undefined);
    text = worked(topic, values ? `₹${values.principal} at ${values.annual}% for ${values.years} years` : question, data.variant, capture);
  } else if (path && ["explain", "example", "simpler"].includes(intent ?? "")) {
    const examples = teachingPaths[path].examples;
    pathExample = savedPath === path && data.pathExample !== undefined
      ? (data.pathExample + 1) % examples.length : data.variant % examples.length;
    text = pathExplanation(path, level, intent === "explain" && (path === "business" || guidedRequest.test(question))) +
      "\n\nExample · " + examples[pathExample];
  }
  else if (intent === "example" || (intent === "simpler" && /\b(?:example|illustration)\b/i.test(question))) {
    const hasWorkedNumbers = ["2-3", "2-4", "2-5", "4-1"].includes(topic.id);
    const example = hasWorkedNumbers && (/\d/.test(question) || (followUp && data.variant))
      ? worked(topic, question, data.variant, capture)
      : followUp && data.variant % 2 === 1
        ? [material.scenario, material.choices[material.correct], material.reason].join(" ")
        : material.example;
    text = explanation + "\n\nExample · " + example;
  } else if (intent === "simpler") {
    if (carry && carry.objective === topic.id) {
      capture(carry);
      text = topic.id === "2-4"
        ? "Picture each row as a new year. The next row starts with everything in the last row’s ending balance, so the earlier interest earns money too."
        : "Read the interest column. It stays the same because every calculation uses the starting deposit, even though the balance grows.";
    } else {
      text = foundation + "\n\nTry tracing this example. " + material.example;
    }
  } else if (carry && carry.objective === topic.id && /^why\s+(?:is|does|would)\s+(?:that|it|this)\b/i.test(question)) {
    capture(carry);
    text = topic.id === "2-4"
      ? "The rate does not have to rise for the interest to grow. Next year the same rate is applied to a bigger balance. The rows show the interest on each year’s opening balance."
      : "The earlier interest is added to the value you receive, while the rate keeps being applied to the original principal. That is why every annual interest amount stays the same.";
  } else if (guidedRequest.test(question) && !path && intent === "explain") {
    text = ["1. " + foundation, "2. " + material.example, "3. " + material.application].join("\n\n");
  } else if (intent === "compare") {
    const selected = new Set(topics.map((item) => item.id));
    if (selected.has("5-4") && selected.has("5-3"))
      text = /\b(?:sip|systematic investment plan)\b/i.test(question)
        ? "An ETF is an investment product bought and sold on an exchange. A SIP is a schedule for making regular investments. Compare the investment itself separately from how often you contribute."
        : inTopicComparison["5-4"];
    else if (selected.has("2-3") && selected.has("2-4"))
      text = "Simple interest is worked out on the starting amount every year. Compound interest is worked out on the growing balance, including earlier interest. At 5% annually on ₹2,000 for two years, simple interest earns ₹200 and compound interest earns ₹205, before taxes and fees.";
    else text = comparison || topics.map((item) => item.title + " · " + item.reference).join("\n\n");
  }
  else if (intent === "revision")
    text =
      (mistakes.some((entry) => entry.kind === "miss/" + topic.id)
        ? "A recent answer suggests you should revisit this topic. "
        : skill?.review && skill.review <= dayIST()
          ? "This topic is due for recall practice. "
          : "Refresh the central idea, then check it without hints. ") +
      foundation;

  if (data.portfolio && topic.id === "9-1") {
    const holdings=await tx.rows<{symbol:string;qty:number}>("SELECT symbol,qty FROM holdings WHERE owner=? AND qty>0",[owner]);
    const quotes=exchangeSnapshot(tickNow(),await marketRules(tx));
    const sectors=new Map<string,number>();
    for(const h of holdings){
      const c=quotes.find(q=>q.symbol===h.symbol);
      if(c)sectors.set(c.sector,(sectors.get(c.sector)??0)+h.qty*c.price);
    }
    const values=[...sectors.values()];
    const invested=values.reduce((a,b)=>a+b,0);
    const [cost]=await tx.rows<{fees:number}>("SELECT COALESCE(SUM(fee),0) AS fees FROM orders WHERE owner=? AND status='filled'",[owner]);
    text+="\n\nYour fictional portfolio holds "+holdings.length+" companies across "+sectors.size+" sectors. "+
      (invested?"The largest sector represents "+(100*Math.max(...values)/invested).toFixed(1)+"% of invested value, excluding cash. Consider how one sector shock could affect several positions. ":"No shares are held. ")+
      "Recorded execution fees total "+money(Number(cost.fees),2)+". The spread and slippage also affect the execution price.";
  }
  const practice =
    intent === "practice" || (intent === "harder" &&
      (Boolean(data.action) || /\b(?:question|one|exercise|problem|challenge|quiz)\b/i.test(question)))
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
    path,
    pathExample,
    pathLinks: path ? selectTopics(teachingPaths[path].lessons).map(({ id, title }) => ({ id, title })) : undefined,
    adventure: path === "business" ? "shop" : undefined,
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
    calculation: example.calculation,
    table: example.calculation ? interestTable(example.calculation) : undefined,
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
    reason: [practiceCorrection(material, choice), result.reason].filter(Boolean).join(" "),
    chosen: material.choices[choice],
    correctAnswer: material.choices[material.correct],
  };
}
