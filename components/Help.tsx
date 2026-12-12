"use client";

import { useContext, useState } from "react";
import { readOnboarding } from "@/lib/onboarding";
import Image from "next/image";
import { guide } from "@/lib/user-guide";
import { primarySections, pathFor } from "./navigation";
import { TutorialOptions } from "./ContextualGuide";
import { Context, PageHead } from "./shared";

export default function Help() {
  const game = useContext(Context);
  const [query, setQuery] = useState("");
  const terms = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const sections = guide.map(({ entries, title }) => ({
    title,
    entries: entries.filter(([heading, content]) => terms.every((term) => (title + " " + heading + " " + content).toLowerCase().includes(term))),
  })).filter(({ entries }) => entries.length);
  const progress = readOnboarding(game?.s.profile.preferences.onboarding);
  return (
    <>
      <PageHead eyebrow="MARKETQUEST" title="Help & User Guide" sub="Find a feature, get help signing in, or take the tour again." />
      <section className="panel feature form guide-search">
        <label>Search the guide<input type="search" data-tour-anchor="guide-search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Try password, portfolio or Android" /></label>
        {game && <div className="tour-controls">
          {progress?.status === "paused" && <button type="button" disabled={game.busy} onClick={() => void game.cmd("onboarding", { revision: progress.revision, step: progress.step, status: "active" })}>Resume tutorial</button>}
          <button type="button" disabled={game.busy} onClick={() => void game.cmd("onboarding", { revision: progress?.revision ?? null, step: 0, status: "active" })}>Restart tutorial</button>
        </div>}
      </section>
      {!terms.length && <>
        <details className="panel feature guide-section">
          <summary>What’s new in this update</summary>
          <p>Coach understands more everyday questions and keeps your active topic between replies. Try the stock or business learning path, or use the guided examples below. The latest offline field guide opens without a connection after the app updates online.</p>
        </details>
        <TutorialOptions />
      </>}
      <div className="guide-results" aria-live="polite">
        {!sections.length && <p>No matching articles. Try a shorter search.</p>}
        {sections.map(({ title, entries }) => (
          <section className="panel feature guide-section" key={title}>
            <h2>{title}</h2>
            {entries.map(([heading, body]) => <details key={heading} open={terms.length ? true : undefined}><summary>{heading}</summary><p>{body}</p>
              {heading === "Find your way around" && <nav className="guide-tab-links" aria-label="Try the five tabs">
                {primarySections.map(([destination, name]) => <a className="secondary" key={destination} href={pathFor(destination)} onClick={(event) => {
                  if (!game || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
                  event.preventDefault();
                  game.go(destination);
                }}>{name}</a>)}
              </nav>}
              {heading === "Portfolio, holdings and orders" && <Image className="guide-diagram" src="/guide/virtual-wallet.svg" alt="Fictional example: ₹1,00,000 starting cash, less a ₹300 order and ₹2 fee, leaves ₹99,698 available; securities are shown under holdings." width={440} height={126} />}
              {heading === "Offline field guide and bug reports" && <p><a href="/offline.html">Open the offline field guide</a> · <a href="mailto:marketquest.noreply@gmail.com">Email support</a></p>}
            </details>)}
          </section>
        ))}
      </div>
    </>
  );
}
