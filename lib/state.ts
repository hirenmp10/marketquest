import { replayNames } from "./replay";
import { type Tx, mode } from "./db";
import { book, settle, marketRules, type Order } from "./trading";
import { tickNow } from "./market";
import { exchangeSnapshot, modelFor } from "./economy";
import { dayIST, streakOf } from "./curriculum";
import { challengeObjective, recommendObjective, type Mastery } from "./learning";
import { leagueEligible, leagues } from "./social";
import { isAdmin } from "./identity";
import type { PrivateLearning } from "./privacy";
// Only public synthetic quotes are shared. Player balances and progress are
// always read inside the player's current transaction.
let latestQuotes:
  { key: string; market: ReturnType<typeof exchangeSnapshot> } | undefined;

export async function snapshot(tx: Tx, id: string, privateLearning: PrivateLearning = null) {
  const t = tickNow();
  const day = dayIST();
  const rules = await marketRules(tx);
  const reconciling = !(await settle(tx, id, t, rules));
  const model = modelFor(rules);
  const key = [t, rules.seed, rules.version, rules.eventMinutes, model?.start, model?.key].join("/");
  if (latestQuotes?.key !== key) {
    latestQuotes = {
      key,
      market: exchangeSnapshot(t, rules),
    };
  }
  const market = latestQuotes.market;
  const [
    wallet,
    [profile],
    xp,
    mastery,
    orders,
    history,
    [month],
    expenses,
    [accuracy],
    activities,
    scenarios,
    recoveryDays,
    watchlist,
    journals,
    groups,
    plans,
    notices,
    [explored],
    evidence,
  ] = await Promise.all([
    book(tx, id, rules),
    tx.rows<{
      name: string;
      onboarded: number;
      adult: number;
      share: number;
      preferences: string;
    }>(
      "SELECT name,onboarded,adult,share,preferences FROM profiles WHERE id=?",
      [id],
    ),
    tx.rows<{ amount: number; created: string; event: string }>(
      "SELECT amount,created,event FROM xp WHERE owner=? ORDER BY created DESC",
      [id],
    ),
    tx.rows<Mastery>(
      "SELECT objective,score,attempts,review FROM mastery WHERE owner=?",
      [id],
    ),
    tx.rows<Order>(
      "SELECT id,symbol,qty,side,kind,cap,price,fee,status,tick,filled_tick,request_id FROM orders WHERE owner=? ORDER BY tick DESC,id DESC LIMIT 100",
      [id],
    ),
    tx.rows<Order>(
      "SELECT symbol,qty,side,price,fee,filled_tick FROM orders WHERE owner=? AND status='filled' AND filled_tick>=? ORDER BY filled_tick DESC",
      [id, market[0].bars[0].tick],
    ),
    tx.rows<{ total: number }>(
      "SELECT COALESCE(SUM(amount),0) AS total FROM expenses WHERE owner=? AND day LIKE ?",
      [id, day.slice(0, 7) + "%"],
    ),
    tx.rows<{ id: string; category: string; amount: number; day: string }>(
      "SELECT id,category,amount,day FROM expenses WHERE owner=? ORDER BY day DESC,id LIMIT 50",
      [id],
    ),
    tx.rows<{ n: number; correct: number }>(
      "SELECT COUNT(*) AS n,COALESCE(SUM(correct),0) AS correct FROM attempts WHERE owner=?",
      [id],
    ),
    tx.rows<{ kind: string }>(
      "SELECT kind FROM activities WHERE owner=? AND day=? AND kind NOT LIKE 'evidence/%' AND kind NOT LIKE 'miss/%' AND kind NOT LIKE 'expert-eligible/%' AND kind NOT LIKE 'guided/%' AND kind NOT LIKE 'application/%' AND kind NOT LIKE 'retention/%'",
      [id, day],
    ),
    tx.rows<{
      id: string;
      name: string;
      lesson: string;
    }>("SELECT id,name,lesson FROM scenarios ORDER BY id LIMIT 50"),
    tx.rows<{ day: string }>(
      "SELECT day FROM activities WHERE owner=? AND kind='streak-recovery'",
      [id],
    ),
    tx.rows<{ symbol: string }>("SELECT symbol FROM watchlist WHERE owner=?", [
      id,
    ]),
    tx.rows<{ id: string; body: string; created: string }>(
      "SELECT id,body,created FROM journals WHERE owner=? ORDER BY created DESC LIMIT 50",
      [id],
    ),
    privateLearning ? [] : leagues(tx, id),
    tx.rows<{ tool: string; inputs: string }>(
      "SELECT tool,inputs FROM plans WHERE owner=?",
      [id],
    ),
    tx.rows<{ body: string; day: string; kind: string }>(
      "SELECT body,day,kind FROM notices WHERE owner=? ORDER BY day DESC LIMIT 20",
      [id],
    ),
    tx.rows<{ count: number }>(
      "SELECT COUNT(DISTINCT lessons.objective) AS count FROM assignments JOIN lessons ON lesson=lessons.id WHERE owner=?", [id],
    ),
    tx.rows<{ kind: string }>(
      "SELECT DISTINCT kind FROM activities WHERE owner=? AND (kind LIKE 'guided/%' OR kind LIKE 'application/%' OR kind LIKE 'retention/%')", [id],
    ),
  ]);
  const completed = xp
    .filter((x) => x.event.startsWith("lesson/"))
    .map((x) => x.event.slice(7));
  const quantities = new Map(wallet.holdings.map((h) => [h.symbol, h.qty]));
  let cash = wallet.cash,
    index = 0;
  // Rewind the current ledger to each plotted minute. Older fills are already included in the opening positions.
  const equity = market[0].bars.map(() => 0);
  for (let i = equity.length - 1; i >= 0; i--) {
    const tick = market[0].bars[i].tick;
    while (index < history.length && history[index].filled_tick! > tick) {
      const fill = history[index++],
        signedQty = fill.side === "buy" ? fill.qty : -fill.qty;
      quantities.set(
        fill.symbol,
        (quantities.get(fill.symbol) || 0) - signedQty,
      );
      cash += signedQty * fill.price + fill.fee;
    }
    equity[i] = market.reduce(
      (total, c) => total + (quantities.get(c.symbol) || 0) * c.bars[i].close,
      cash,
    );
  }
  const prefs = JSON.parse(profile.preferences) as Record<string, string>;
  const dayNumber = Math.floor(Date.parse(day + "T00:00:00Z") / 86400000);
  const practiceByGoal: Record<string, string[]> = {
    "Build a savings habit": [
      "Savings goal",
      "Emergency fund",
      "Compound interest",
    ],
    "Understand markets": ["SIP projection", "Compound interest", "Inflation"],
    "Learn business basics": [
      "Break-even point",
      "Loan comparison",
      "Expense tracker",
    ],
    "Practise trading": ["Compound interest", "Expense tracker", "Loan comparison"],
    "Understand the economy": ["Inflation", "Future goal", "Compound interest"],
  };
  const practice = practiceByGoal[prefs.goal] || [
    "Allowance budget",
    "Expense tracker",
    "Savings goal",
  ];
  const studyPlan = {
    track: prefs.track || "Guided fundamentals",
    minutes: Number(prefs.minutes || 20),
    lab: completed.length ? practice[dayNumber % practice.length] : practice[0],
    company: market[dayNumber % market.length].symbol,
  };
  return {
    eventMinutes: rules.version >= 3 ? rules.eventMinutes : 180,
    marketVersion: model && t>model.start ? 4 : rules.version,
    reconciling,
    tradingCosts: {fee:rules.fee,slippage:rules.slippage},
    studyPlan,
    expenseMonth: month.total,
    expenses,
    badges: xp
      .filter((x) => x.event.startsWith("world/"))
      .map((x) => Number(x.event.slice(6))),
    accuracy,
    activities: activities.map((activity) => activity.kind),
    scenarios,
    replayNames,
    mode: mode(),
    privateLearning,
    leagueSharing: !privateLearning && !!profile.share && await leagueEligible(tx, id),
    devicePush: (JSON.parse(profile.preferences) as { push?: { enabled: boolean; categories: import("./push-policy").PushCategory[] } }).push,
    profile: {
      ...profile,
      ...(privateLearning ? { adult: 0, share: 0 } : {}),
      preferences: prefs,
    },
    admin: isAdmin(id),
    today: day,
    tick: t,
    xp: xp.reduce((s, x) => s + x.amount, 0),
    streak: streakOf([
      ...xp.map((x) => x.created),
      ...recoveryDays.map((recovery) => recovery.day),
    ]),
    todayLessons: xp.filter(
      (x) => x.created === day && x.event.startsWith("lesson/"),
    ).length,
    weeklyLessons: xp.filter(
      (x) =>
        x.event.startsWith("lesson/") &&
        x.created >= dayIST(new Date(Date.now() - 6 * 86400000)),
    ).length,
    completed,
    mastery,
    learningEvidence: {
      explored: Number(explored.count),
      completed: completed.length,
      guided: evidence.filter(({ kind }) => kind.startsWith("guided/")).length,
      application: new Set(evidence.filter(({ kind }) => !kind.startsWith("guided/")).map(({ kind }) => kind.split("/")[1])).size,
      mastery: mastery.filter(({ score }) => score >= 3).length,
      retention: evidence.filter(({ kind }) => kind.startsWith("retention/")).length,
    },
    next: recommendObjective(mastery, completed, prefs.goal, prefs.placement).id,
    challenge: challengeObjective(mastery),
    market,
    wallet,
    orders,
    equity,
    watchlist: watchlist.map((company) => company.symbol),
    journals,
    groups,
    plans,
    notices,
  };
}
export type State = Awaited<ReturnType<typeof snapshot>>;
