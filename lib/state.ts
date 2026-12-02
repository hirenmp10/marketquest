import { type Tx, mode } from "./db";
import { book, settle, marketRules, type Order } from "./trading";
import { marketSnapshot, tickNow } from "./market";
import { dayIST, streakOf, objectives } from "./curriculum";
import { type Mastery } from "./lessons";
import { leagues } from "./social";
import { isAdmin } from "./identity";
export async function snapshot(tx: Tx, id: string) {
  const t = tickNow();
  await settle(tx, id, t);
  const wallet = await book(tx, id);
  const [profile] = await tx.rows<{
    name: string;
    onboarded: number;
    adult: number;
    share: number;
    preferences: string;
  }>("SELECT name,onboarded,adult,share,preferences FROM profiles WHERE id=?", [
    id,
  ]);
  const xp = await tx.rows<{ amount: number; created: string; event: string }>(
    "SELECT amount,created,event FROM xp WHERE owner=? ORDER BY created DESC",
    [id],
  );
  const mastery = await tx.rows<Mastery>(
    "SELECT objective,score,attempts,review FROM mastery WHERE owner=?",
    [id],
  );
  const completed = xp
    .filter((x) => x.event.startsWith("lesson/"))
    .map((x) => x.event.slice(7));
  const rules = await marketRules(tx);
  const market = marketSnapshot(
    t,
    rules.seed,
    rules.version,
    rules.eventMinutes,
  );
  const day = dayIST();
  const orders = await tx.rows<Order>(
    "SELECT id,symbol,qty,side,kind,cap,price,fee,status,tick,filled_tick,request_id FROM orders WHERE owner=? ORDER BY tick DESC,id DESC LIMIT 100",
    [id],
  );
  const history = await tx.rows<Order>(
    "SELECT symbol,qty,side,price,fee,filled_tick FROM orders WHERE owner=? AND status='filled' AND filled_tick>=? ORDER BY filled_tick DESC",
    [id, market[0].bars[0].tick],
  );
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
  const [month] = await tx.rows<{ total: number }>(
    "SELECT COALESCE(SUM(amount),0) AS total FROM expenses WHERE owner=? AND day LIKE ?",
    [id, day.slice(0, 7) + "%"],
  );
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
    studyPlan,
    expenseMonth: month.total,
    expenses: await tx.rows<{
      id: string;
      category: string;
      amount: number;
      day: string;
    }>(
      "SELECT id,category,amount,day FROM expenses WHERE owner=? ORDER BY day DESC,id LIMIT 50",
      [id],
    ),
    badges: xp
      .filter((x) => x.event.startsWith("world/"))
      .map((x) => Number(x.event.slice(6))),
    accuracy: await tx
      .rows<{ n: number; correct: number }>(
        "SELECT COUNT(*) AS n,COALESCE(SUM(correct),0) AS correct FROM attempts WHERE owner=?",
        [id],
      )
      .then((r) => r[0]),
    activities: (
      await tx.rows<{ kind: string }>(
        "SELECT kind FROM activities WHERE owner=? AND day=?",
        [id, day],
      )
    ).map((a) => a.kind),
    scenarios: await tx.rows<{
      id: string;
      name: string;
      seed: number;
      start: number;
      lesson: string;
    }>("SELECT * FROM scenarios ORDER BY id LIMIT 50"),
    mode: mode(),
    profile: {
      ...profile,
      preferences: JSON.parse(profile.preferences) as Record<string, string>,
    },
    admin: isAdmin(id),
    today: day,
    tick: t,
    xp: xp.reduce((s, x) => s + x.amount, 0),
    streak: streakOf([
      ...xp.map((x) => x.created),
      ...(
        await tx.rows<{ day: string }>(
          "SELECT day FROM activities WHERE owner=? AND kind='streak-recovery'",
          [id],
        )
      ).map((r) => r.day),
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
    next:
      objectives.find((o) => !completed.includes(o.id))?.id ??
      objectives.at(-1)!.id,
    market,
    wallet,
    orders,
    equity,
    watchlist: (
      await tx.rows<{ symbol: string }>(
        "SELECT symbol FROM watchlist WHERE owner=?",
        [id],
      )
    ).map((x) => x.symbol),
    journals: await tx.rows<{ id: string; body: string; created: string }>(
      "SELECT id,body,created FROM journals WHERE owner=? ORDER BY created DESC LIMIT 50",
      [id],
    ),
    groups: await leagues(tx, id),
    plans: await tx.rows<{ tool: string; inputs: string }>(
      "SELECT tool,inputs FROM plans WHERE owner=?",
      [id],
    ),
    notices: await tx.rows<{ body: string; day: string; kind: string }>(
      "SELECT body,day,kind FROM notices WHERE owner=? ORDER BY day DESC LIMIT 20",
      [id],
    ),
  };
}
export type State = Awaited<ReturnType<typeof snapshot>>;
