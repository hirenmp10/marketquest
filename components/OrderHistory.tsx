"use client";
import { useGame } from "./shared";
import { money } from "@/lib/market";
export default function OrderHistory() {
  const { s, cmd } = useGame();
  return (
    <section className="panel feature">
      <h2>Order history</h2><small className="fictional-label">Fictional trades · Virtual ₹</small>
      {s.orders.length ? (
        <div className="tablewrap">
          <table>
            <thead>
              <tr>
                {[
                  "Company",
                  "Side",
                  "Shares",
                  "Type",
                  "Fill / limit",
                  "Fee",
                  "Status",
                ].map((h) => (
                  <th key={h}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {s.orders.map((o) => (
                <tr key={o.id}>
                  <td>{o.symbol}</td>
                  <td>{o.side}</td>
                  <td>{o.qty}</td>
                  <td>{o.kind}</td>
                  <td>{money(o.price || o.cap, 2)}</td>
                  <td>{money(o.fee, 2)}</td>
                  <td>
                    {o.status}{" "}
                    {o.status === "pending" && (
                      <button
                        className="textlink"
                        onClick={() => cmd("cancel", o.id)}
                      >
                        Cancel
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="empty">Your first simulated order will appear here.</p>
      )}
    </section>
  );
}
