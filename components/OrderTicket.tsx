"use client";
import { useState } from "react";
import { Wallet, ArrowRight, Check } from "lucide-react";
import { useGame, Dialog, Chip } from "./shared";
import { money, orderBook, type Quote } from "@/lib/market";
export default function OrderTicket({ c }: { c: Quote }) {
  const { s, cmd, busy, notify, message } = useGame();
  const [side, sideSet] = useState<"buy" | "sell">("buy"),
    [kind, kSet] = useState<"market" | "limit">("market"),
    [qty, qSet] = useState("1"),
    [limit, lim] = useState((c.price / 100).toFixed(2)),
    [rejected, reject] = useState(false),
    [ticket, setTicket] = useState<{ requestId: string; tick: number } | null>(
      null,
    );
  const book = orderBook(c.bars[95], Number(qty), s.tradingCosts.slippage);
  const gross = book[side] * Number(qty);
  const cost = Math.ceil(gross*s.tradingCosts.fee/10000);
  const submit = async () => {
    if (!ticket) return;
    const r = await cmd("order", {
      symbol: c.symbol,
      side,
      kind,
      qty: Number(qty),
      cap: kind === "limit" ? Math.round(Number(limit) * 100) : 0,
      ...ticket,
    });
    if (r) {
      notify("Virtual order recorded. Check Portfolio & orders for its status.");
      setTicket(null);
    } else reject(true);
  };
  return (
    <form
      className="panel feature form ticket"
      onSubmit={(e) => {
        e.preventDefault();
        reject(false);
        setTicket({ requestId: crypto.randomUUID(), tick: s.tick });
      }}
    >
      <div className="cardhead">
        <Wallet size={18} />
        <h2>Order ticket</h2>
      </div>
      <div className="tabs">
        {(["buy", "sell"] as const).map((x) => (
          <button
            key={x}
            type="button"
            aria-pressed={side === x}
            onClick={() => sideSet(x)}
          >
            {x === "buy" ? "Buy" : "Sell"}
          </button>
        ))}
      </div>
      <label>
        Order type
        <select
          value={kind}
          onChange={(e) => kSet(e.target.value as typeof kind)}
        >
          <option value="market">Market order</option>
          <option value="limit">Limit order</option>
        </select>
      </label>
      <label>
        Shares
        <input
          type="number"
          required
          min="1"
          max="100000"
          step="1"
          value={qty}
          onChange={(e) => qSet(e.target.value)}
        />
      </label>
      {kind === "limit" && (
        <label>
          Limit price (₹)
          <input
            type="number"
            required
            min=".01"
            max="1000000"
            step=".01"
            value={limit}
            onChange={(e) => lim(e.target.value)}
          />
        </label>
      )}
      <p>
        Available cash <b>{money(s.wallet.available, 2)}</b>
      </p>
      <button className="primary" disabled={busy}>
        Review {side} order
        <ArrowRight size={15} />
      </button>
      {ticket && (
        <Dialog title="Confirm virtual order" close={() => setTicket(null)}>
          <Chip>Paper trading</Chip>
          <h3>
            {side === "buy" ? "Buy" : "Sell"} {qty} × {c.symbol}
          </h3>
          <p>
            {kind === "limit"
              ? "Limit price " + money(Math.round(Number(limit) * 100), 2)
              : "Current quote " + money(c.price, 2)}{" "}
            per share. Fictional company · Virtual ₹ only. Synthetic execution includes simulated slippage and fees.
            A limit order may stay pending.
          </p>
          {s.marketVersion===4 && <p>{kind==="market"
            ? "Estimated execution "+money(book[side],2)+" per share, fee "+money(cost,2)+", net "+money(gross+(side==="buy"?cost:-cost),2)+". The quote can change before confirmation."
            : "Unfilled limits expire after 24 hours. The limit applies to the execution price before fees."}</p>}
          {rejected && message && (
            <p className="danger" role="alert">
              {message}
            </p>
          )}
          <button
            type="button"
            className="primary"
            disabled={busy}
            onClick={submit}
          >
            Confirm order
            <Check size={16} />
          </button>
        </Dialog>
      )}
    </form>
  );
}
