"use client";
import { useState } from "react";
import { useGame } from "./shared";
import { money } from "@/lib/market";
import { expenseCategories } from "@/lib/finance";
export default function Expenses() {
  const { s, cmd, busy } = useGame(),
    [category, setCategory] = useState<string>(expenseCategories[0]),
    [amount, setAmount] = useState(""),
    [day, setDay] = useState(s.today),
    [request, setRequest] = useState("");
  return (
    <section className="panel feature">
      <h2>Practice expense diary</h2>
      <p>
        Record fictional expenses for a student allowance. This month’s total is{" "}
        {money(s.expenseMonth, 2)}.
      </p>
      <form
        className="form"
        onSubmit={async (e) => {
          e.preventDefault();
          const requestId = request || crypto.randomUUID();
          setRequest(requestId);
          if (
            await cmd("expense", {
              category,
              amount: Math.round(Number(amount) * 100),
              day,
              requestId,
            })
          ) {
            setRequest("");
            setAmount("");
          }
        }}
      >
        <label>
          Scenario category
          <select
            value={category}
            onChange={(e) => {
              setCategory(e.target.value);
              setRequest("");
            }}
          >
            {expenseCategories.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </label>
        <label>
          Fictional expense (₹)
          <input
            required
            min=".01"
            step=".01"
            max="1000000"
            type="number"
            value={amount}
            onChange={(e) => {
              setAmount(e.target.value);
              setRequest("");
            }}
          />
        </label>
        <label>
          Practice date
          <input
            type="date"
            required
            value={day}
            onChange={(e) => {
              setDay(e.target.value);
              setRequest("");
            }}
          />
        </label>
        <button className="secondary" disabled={busy}>
          Record expense
        </button>
      </form>
      {s.expenses.map((x) => (
        <div className="quickrow" key={x.id}>
          <span className="grow">
            <b>{x.category}</b>
            <small>{x.day}</small>
          </span>
          <b>{money(x.amount, 2)}</b>
          <button
            aria-label={"Remove " + x.category + " entry"}
            onClick={() => cmd("removeExpense", x.id)}
          >
            Remove
          </button>
        </div>
      ))}
    </section>
  );
}
