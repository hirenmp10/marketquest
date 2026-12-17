"use client";
import dynamic from "next/dynamic";
import { useState } from "react";
import {
  ArrowUpRight,
  Bookmark,
  ChartCandlestick,
  ChartSpline,
  RefreshCw,
  Search,
  TrendingUp,
} from "lucide-react";
import { useGame, PageHead, Spark, Chip } from "./shared";
import { money, orderBook } from "@/lib/market";
import News from "./News";
import Scenario from "./Scenario";
import { marketEventImpact } from "@/lib/market";
import { marketEvent, fictionalEarnings } from "@/lib/providers";
const EquityChart = dynamic(() => import("./EquityChart"), { ssr: false });
import Chart from "./MarketChart";
import Trading from "./OrderTicket";
import Orders from "./OrderHistory";
export default function Exchange({ portfolio }: { portfolio: boolean }) {
  const { s, cmd, notify, go } = useGame(),
    [selected, select] = useState(() =>
      typeof window === "undefined"
        ? "PRSM"
        : sessionStorage.getItem("mq-symbol") || "PRSM",
    ),
    [search, filter] = useState(""),
    [sector, setSector] = useState("All sectors"),
    [watch, watchOnly] = useState(false),
    [line, lineSet] = useState(false),
    [range, setRange] = useState(48),
    [journal, setJournal] = useState("");
  const c = s.market.find((c) => c.symbol === selected) || s.market[0],
    list = s.market.filter(
      (x) =>
        (!watch || s.watchlist.includes(x.symbol)) &&
        (sector === "All sectors" || x.sector === sector) &&
        (x.name + " " + x.symbol).toLowerCase().includes(search.toLowerCase()),
    );
  const holdings = s.wallet.holdings.map((h) => ({
      ...h,
      c: s.market.find((c) => c.symbol === h.symbol)!,
    })),
    assets = holdings.reduce((sum, h) => sum + h.qty * h.c.price, 0),
    basis = holdings.reduce((sum, h) => sum + h.basis, 0),
    total = s.wallet.cash + assets;
  if (portfolio) {
    const sectors = holdings.reduce<Record<string, number>>(
      (result, h) => ({
        ...result,
        [h.c.sector]: (result[h.c.sector] || 0) + h.qty * h.c.price,
      }),
      {},
    );
    let peak = s.equity[0],
      draw = 0;
    for (const v of s.equity) {
      peak = Math.max(peak, v);
      if (peak > 0) draw = Math.max(draw, (peak - v) / peak);
    }
    return (
      <>
        <PageHead
          eyebrow="PAPER TRADING"
          title="Virtual portfolio"
          sub="Fictional companies and virtual rupees. Review exposure and record your reasoning."
        />
        <div className="stats">
          {[
            ["Portfolio value", total],
            ["Available cash", s.wallet.available],
            ["Reserved cash", s.wallet.reserved],
            ["Market value", assets],
          ].map(([l, v]) => (
            <div className="stat panel" key={l}>
              <small>{l}</small>
              <strong>{money(Number(v), 2)}</strong>
            </div>
          ))}
        </div>
        <div className="dashboard-grid">
          <section className="panel feature">
            <h2>Portfolio equity</h2><small className="fictional-label">Fictional · Virtual ₹</small>
            <EquityChart values={s.equity} />
            <small>
              96 simulator minutes · Maximum drawdown {(draw * 100).toFixed(2)}%
            </small>
          </section>
          <section className="panel feature">
            <h2>Profit & loss</h2><small className="fictional-label">Fictional · Virtual ₹</small>
            <p>
              Realized <b>{money(s.wallet.realized, 2)}</b>
            </p>
            <p>
              Unrealized <b>{money(assets - basis, 2)}</b>
            </p>
            <p>
              Invested cost <b>{money(basis, 2)}</b>
            </p>
          </section>
        </div>
        <section className="panel feature">
          <div className="cardhead">
            <h2 data-tour-anchor="wallet">Holdings & exposure</h2><small className="fictional-label">Fictional · Virtual ₹</small>
            <button className="textlink" onClick={() => go("market")}>
              Open market
              <ArrowUpRight size={14} />
            </button>
          </div>
          {holdings.length ? (
            holdings.map((h) => (
              <div className="quickrow" key={h.symbol}>
                <TrendingUp size={18} />
                <span className="grow">
                  <b>
                    {h.c.name} · {h.qty} shares
                  </b>
                  <small>
                    {h.c.sector} · average cost {money(h.basis / h.qty, 2)}
                  </small>
                </span>
                <span>
                  {money(h.qty * h.c.price, 2)}
                  <small>
                    {((100 * h.qty * h.c.price) / total).toFixed(1)}% of assets
                  </small>
                </span>
              </div>
            ))
          ) : (
            <p className="empty">
              Your wallet is all virtual cash. Explore a fictional company to
              practise your first order.
            </p>
          )}
        </section>
        <section className="panel feature">
          <h2>Sector allocation</h2>
          {Object.entries({ ...sectors, Cash: s.wallet.cash })
            .sort((a, b) => b[1] - a[1])
            .map(([sector, v]) => (
              <div className="allocation" key={sector}>
                <div className="level-line">
                  <span>{sector}</span>
                  <b>{(total > 0 ? (100 * v) / total : 0).toFixed(1)}%</b>
                </div>
                <progress max={Math.max(1, total)} value={v} />
              </div>
            ))}
          {Math.max(0, ...Object.values(sectors)) > total * 0.5 && (
            <p>
              More than half your virtual portfolio is in one sector. Compare
              how a sector-wide decline would affect the whole portfolio.
            </p>
          )}
        </section>
        <Orders />
        <section className="panel feature">
          <h2>Decision journal</h2>
          <form
            className="form"
            onSubmit={async (e) => {
              e.preventDefault();
              if (await cmd("journal", journal)) {
                setJournal("");
                notify("Journal entry saved");
              }
            }}
          >
            <label>
              What did you consider?
              <textarea
                required
                minLength={5}
                maxLength={800}
                value={journal}
                onChange={(e) => setJournal(e.target.value)}
                placeholder="Record a hypothesis, risk or lesson…"
              />
            </label>
            <button className="secondary">Save entry</button>
          </form>
          {s.journals.map((j) => (
            <blockquote key={j.id}>
              {j.body}
              <small>{j.created.slice(0, 10)}</small>
            </blockquote>
          ))}
        </section>
      </>
    );
  }
  const bars = c.bars.slice(-range);
  const event = marketEvent(s.tick, s.eventMinutes);
  const earnings = c.report ?? fictionalEarnings(c, s.tick, s.eventMinutes);
  const previousEarnings = c.previous ?? fictionalEarnings(c, s.tick - s.eventMinutes, s.eventMinutes);
  const margin = (profit: number, revenue: number) => (100 * profit / revenue).toFixed(1);
  const eventPressure = c.report?.pressure ?? marketEventImpact(c, s.tick, s.marketVersion, s.eventMinutes);
  const book = orderBook(c.bars[95],1,s.tradingCosts.slippage);
  const held = s.wallet.holdings.find((holding) => holding.symbol === c.symbol)?.qty ?? 0;
  const lossPerShare = Math.round(c.price * 0.05);
  const exampleQuantity = held || 10;
  const quoteTime = new Intl.DateTimeFormat("en-IN", {
    hour: "numeric",
    minute: "2-digit",
    timeZone: "Asia/Kolkata",
  }).format(new Date(s.tick * 60_000));
  return (
    <>
      <PageHead
        eyebrow="SYNTHETIC EXCHANGE"
        title="Market simulator"
        sub="Practise with fictional companies and virtual rupees. Generated prices let everyone learn without using live exchange data."
      />
      <div className="market-layout">
        <section className="panel feature">
          <div className="cardhead">
            <div className="grow">
              <small>
                {c.sector} · {c.symbol}
              </small>
              <h2>{c.name}</h2>
            </div>
            <button
              aria-label="Toggle watchlist"
              aria-pressed={s.watchlist.includes(c.symbol)}
              className="iconbtn"
              onClick={() => cmd("watch", c.symbol)}
            >
              <Bookmark
                size={18}
                fill={s.watchlist.includes(c.symbol) ? "currentColor" : "none"}
              />
            </button>
            <button
              aria-label="Refresh quotes"
              className="iconbtn"
              onClick={() => cmd("state")}
            >
              <RefreshCw size={16} />
            </button>
          </div>
          <div className="quote">
            {money(c.price, 2)}{" "}
            <span className={c.change >= 0 ? "up" : "down"}>
              {c.change.toFixed(2)}% / 60 min
            </span>
          </div>
          <div className="charttools" data-tour-anchor="market-chart">
            <div className="tabs">
              {[24, 48, 96].map((n) => (
                <button
                  key={n}
                  onClick={() => setRange(n)}
                  aria-pressed={n === range}
                >
                  {n}m
                </button>
              ))}
            </div>
            <button className="secondary mini" onClick={() => lineSet(!line)}>
              {line ? (
                <ChartCandlestick size={14} />
              ) : (
                <ChartSpline size={14} />
              )}{" "}
              {line ? "Candles" : "Line"}
            </button>
          </div>
          {c.report && <small>Fictional bid {money(book.bid,2)} · Ask {money(book.ask,2)} · Volume {c.bars[95].volume} shares</small>}
          <Chart bars={bars} line={line} />
          <div className="chart-reading">
            <span>
              Low <b>{money(Math.min(...bars.map((bar) => bar.low)), 2)}</b>
            </span>
            <span>
              High <b>{money(Math.max(...bars.map((bar) => bar.high)), 2)}</b>
            </span>
            <small>Simulated quote · {quoteTime} IST</small>
          </div>
        </section>
        <Trading key={c.symbol} c={c} />
      </div>
      <section className="panel feature">
        <div className="cardhead">
          <TrendingUp size={17} />
          <h2>{c.report?.headline ?? event[0]}</h2>
          <Chip tone="neutral">Fictional news</Chip>
        </div>
        {c.report ? <>
          <p>{c.regime} conditions · Growth {c.report.growth.toFixed(1)}% · Inflation {c.report.inflation.toFixed(1)}% · Policy rate {c.report.rate.toFixed(1)}%</p>
          <p>Profit after interest was {money(c.report.profit-c.report.interest)} against an expectation of {money(c.report.expected)}. Changes in demand, borrowing costs and expectations can pull prices in different directions.</p>
          <button className="textlink" onClick={()=>{sessionStorage.setItem("mq-market-question","Why did "+c.symbol+" move?");go("mentor");}}>Ask Coach about {c.symbol}</button>
        </> : <p>{event[1]}</p>}
        <p>
          {Math.abs(eventPressure) < .0005
            ? "At this point the simulated event adds little direct price pressure."
            : "This event adds simulated " + (eventPressure > 0 ? "upward" : "downward") + " pressure of " + (100 * Math.abs(eventPressure)).toFixed(1) + "% on the log-price scale."}
          {" "}Other model factors can move the quote in a different direction.
        </p>
        <details className="financials">
          <summary>{c.name} · simulated financials</summary>
          {c.report && <p>Debt {money(c.report.debt)} · Interest {money(c.report.interest)} · Simplified cash flow after interest and reinvestment {money(c.report.cashFlow)}. Compare sales with the preceding scenario’s {money(previousEarnings.revenue)}.</p>}
          <p>
            Training scenario · Annual revenue {money(earnings.revenue)}.
            Illustrative operating costs {money(earnings.costs)}. Operating
            profit {money(earnings.profit)}. Its simulated operating margin is{" "}
            {margin(earnings.profit, earnings.revenue)}%, compared with{" "}
            {margin(previousEarnings.profit, previousEarnings.revenue)}% in the preceding scenario.
            Consider what could happen if costs rise while revenue stays flat.
          </p>
        </details>
        <details className="financials">
          <summary>What if the price fell by 5%?</summary>
          <p>
            {held ? "For your " : "For a practice holding of "}{exampleQuantity} virtual shares,
            the position would lose about {money(exampleQuantity * lossPerShare, 2)} in simulated value.
            A price move alone does not change the cash available in your wallet.
          </p>
        </details>
      </section>
      <section className="panel feature">
        <h2>Company directory</h2><small className="fictional-label">Fictional · Virtual ₹</small>
        <div className="filters">
          <label className="search">
            <Search size={16} />
            <input
              aria-label="Search companies"
              value={search}
              onChange={(e) => filter(e.target.value)}
              placeholder="Search companies"
            />
          </label>
          <select
            aria-label="Filter by sector"
            value={sector}
            onChange={(e) => setSector(e.target.value)}
          >
            {["All sectors", ...new Set(s.market.map((c) => c.sector))].map(
              (s) => (
                <option key={s}>{s}</option>
              ),
            )}
          </select>
          <button
            className="secondary"
            aria-pressed={watch}
            onClick={() => watchOnly(!watch)}
          >
            <Bookmark size={14} />
            Watchlist
          </button>
        </div>
        {list.map((x) => (
          <button
            className="tickerrow"
            data-tour-anchor={x.symbol === list[0]?.symbol ? "company" : undefined}
            key={x.symbol}
            onClick={() => {
              select(x.symbol);
              sessionStorage.setItem("mq-symbol", x.symbol);
              window.scrollTo(0, 0);
            }}
          >
            <span className="ticker-icon" style={{ color: x.color }}>
              {x.symbol.slice(0, 1)}
            </span>
            <span className="grow">
              <b>{x.name}</b>
              <small>
                {x.symbol} · {x.sector}
              </small>
            </span>
            <Spark values={x.bars.slice(-30).map((v) => v.close)} />
            <span className="tickerprice">
              <b>{money(x.price, 2)}</b>
              <small className={x.change >= 0 ? "up" : "down"}>
                {x.change.toFixed(2)}%
              </small>
            </span>
          </button>
        ))}
        {!list.length && (
          <p className="empty">
            No matching companies. Adjust the filters or bookmark a company.
          </p>
        )}
      </section>
      <Scenario company={c} />
      <News />
    </>
  );
}
