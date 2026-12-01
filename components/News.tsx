"use client";
import { useState } from "react";
import { useGame } from "./shared";
import type { Headline } from "@/lib/news";
export default function News() {
  const { cmd, busy } = useGame(),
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
              <p>{h.context}</p>
            </article>
          ))}
        </>
      ) : (
        <p>Explore authorized headlines and their economic context.</p>
      )}
    </section>
  );
}
