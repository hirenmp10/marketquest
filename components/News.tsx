"use client";
import { useState } from "react";
import { useGame } from "./shared";
import type { observations } from "@/lib/observations";
import type { Headline } from "@/lib/news";
export default function News() {
  const { cmd, busy } = useGame(),
    [observed, setObserved] = useState<Awaited<
      ReturnType<typeof observations>
    > | null>(null),
    [notes, setNotes] = useState<Record<string, string>>({}),
    [feed, setFeed] = useState<{ items: Headline[]; status: string } | null>(
      null,
    );
  return (
    <section className="panel feature">
      <div className="cardhead">
        <h2>Business headlines</h2>
        <button
          className="textlink"
          disabled={busy}
          onClick={async () => {
            const r = await cmd<NonNullable<typeof feed>>("news");
            if (r) setFeed(r.result);
          }}
        >
          {feed ? "Refresh headlines" : "Load headlines"}
        </button>
      </div>
      {feed ? (
        <>
          {feed.status === "disabled" && (
            <p>
              External headlines require a licensed source. The fictional
              scenario above is available for practice.
            </p>
          )}
          {feed.status === "unavailable" && (
            <p>
              The authorized news source is unavailable. Any saved headlines
              retain their publication dates.
            </p>
          )}
          {(feed.status === "current" || feed.status === "cached") &&
            !feed.items.length && <p>No verified headlines are available.</p>}
          {feed.items.map((h) => (
            <article key={h.url} className="financials">
              <h3>
                <a href={h.url} target="_blank" rel="noopener noreferrer">
                  {h.headline}
                </a>
              </h3>
              <small>
                {h.source} · {new Date(h.published).toLocaleString("en-IN")}
              </small>
              <p>{notes[h.url] || h.context}</p>
              <button
                disabled={busy}
                onClick={async () => {
                  const r = await cmd<{ source: string; text: string }>(
                    "newsExplanation",
                    h.url,
                  );
                  if (r)
                    setNotes({
                      ...notes,
                      [h.url]: r.result.source + " · " + r.result.text,
                    });
                }}
              >
                Explain this headline
              </button>
            </article>
          ))}
        </>
      ) : (
        <p>Explore authorized headlines and their economic context.</p>
      )}
      <details>
        <summary>Economic and licensed market observations</summary>
        <p>
          Published reference data is separate from your simulated exchange.
        </p>
        {(["economic", "quote"] as const).map((kind) => (
          <button
            key={kind}
            disabled={busy}
            onClick={async () => {
              const r = await cmd<NonNullable<typeof observed>>(
                "observations",
                kind,
              );
              if (r) setObserved(r.result);
            }}
          >
            {kind === "economic" ? "Economic series" : "Licensed quotes"}
          </button>
        ))}
        {observed && (
          <div role="status">
            {observed.status === "disabled" ? (
              "This provider is disabled."
            ) : observed.status === "unavailable" ? (
              "The configured source is unavailable."
            ) : (
              <>
                <small>{observed.source}</small>
                {observed.items.map((item) => (
                  <p key={item.label + item.asOf}>
                    {item.label} · {item.value} {item.unit} · {item.asOf}
                  </p>
                ))}
              </>
            )}
          </div>
        )}
      </details>
    </section>
  );
}
