"use client";
import {
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  Check,
  ChevronRight,
  Compass,
  Flame,
  Flag,
  Layers3,
  Map,
  Mountain,
  Route,
  Sparkles,
  Target,
  Timer,
  TrendingUp,
  Wallet,
  Zap,
} from "lucide-react";
import { useGame, Island, TextLink, Spark } from "./shared";
import { worlds, objectives, levelOf } from "@/lib/curriculum";
import { readOnboarding } from "@/lib/onboarding";
import { money } from "@/lib/market";
export default function Home() {
  const { s, go, cmd, busy } = useGame();
  const introduction = readOnboarding(s.profile.preferences.onboarding);
  const next = objectives.find((x) => x.id === s.next)!,
    world = worlds[next.world - 1],
    xp = s.xp,
    level = levelOf(xp);
  const val = s.equity.at(-1)!;
  const achieved = new Set([...s.completed, ...s.mastery.filter((item) => item.score >= 3).map((item) => item.objective)]);
  const done = [...achieved].filter((x) => x.startsWith(world.id + "-")).length;
  const challenge = objectives.find((item) => item.id === s.challenge);
  const revision = s.mastery
    .filter((m) => m.review <= s.today)
    .sort((a, b) => a.score - b.score)[0];
  const start = (id = next.id, expert = false) => {
    sessionStorage.setItem("mq-open-objective", id);
    if (expert) sessionStorage.setItem("mq-open-level", "Expert");
    go("learn");
  };
  const stats = [
    {
      title: "Total XP",
      value: xp.toLocaleString("en-IN"),
      hint: "Level " + level + " explorer",
      icon: Zap,
      tone: "gold",
    },
    {
      title: "Learning streak",
      value: s.streak + " " + (s.streak === 1 ? "day" : "days"),
      hint: "Active learning days",
      icon: Flame,
      tone: "orange",
    },
    {
      title: "Lessons completed",
      value: String(s.completed.length),
      hint: "Across 12 worlds",
      icon: BookOpen,
      tone: "purple",
    },
    {
      title: "Virtual portfolio",
      value: money(val),
      hint:
        money(s.wallet.available) +
        " available · " +
        ((val / 10000000 - 1) * 100).toFixed(2) +
        "%",
      icon: Wallet,
      tone: "mint",
    },
  ];
  const date = new Intl.DateTimeFormat("en-IN", {
    weekday: "short",
    day: "numeric",
    month: "short",
    timeZone: "Asia/Kolkata",
  }).format(new Date());
  return (
    <>
      {introduction?.status === "paused" && (
        <div className="tour-resume panel">
          <span>Pick up where you left off in the introduction.</span>
          <button type="button" className="secondary" disabled={busy} onClick={() => void cmd("onboarding", {
            revision: introduction.revision, step: introduction.step, status: "active",
          })}>Resume introduction</button>
        </div>
      )}
      <div className="heading-row">
        <div className="pagehead">
          <div className="eyebrow">
            <Compass size={13} /> ADVENTURE HQ
          </div>
          <h1>
            {s.profile.onboarded
              ? "Welcome back, " + s.profile.name
              : "Adventure dashboard"}
            <span className="h-dot">.</span>
          </h1>
          <p>
            {s.profile.onboarded
              ? "Ready for your next money challenge?"
              : "Start with one lesson, then put it into practice."}
          </p>
        </div>
        <div className="datebox">
          <span className="date-dot" />
          {date}
        </div>
      </div>
      <section className="hero">
        <div className="mapgrid" />
        <div className="map-rings" />
        <div className="hero-text">
          <span className="world-label">
            <Flag size={13} /> WORLD {String(world.id).padStart(2, "0")}
            <b> / </b>12
          </span>
          <h2>{world.name}</h2>
          <p>
            {world.id === 1
              ? "Build your money foundations, from everyday choices to your very first budget."
              : world.description +
                ". Develop this skill through a practical scenario."}
          </p>
          <button className="primary" onClick={() => start()}>
            {done ? "Continue learning" : "Start learning"}
            <ArrowRight size={16} />
          </button>
        </div>
        <Island index={world.id - 1} className="hero-art" />
        <div className="hero-progress">
          <progress
            aria-label="Current world progress"
            max={world.topics.length}
            value={done}
          />
          <span>
            {done} / {world.topics.length} skills
          </span>
        </div>
      </section>
      <section className="today-strip" aria-label="Your next activity">
        <span className="today-emblem">
          <Target size={22} />
        </span>
        <div>
          <h2>
            {s.profile.onboarded
              ? "Your daily challenge"
              : "Set your learning goal"}
          </h2>
          <p>
            {s.profile.onboarded
              ? "Practise, review, and apply one money skill."
              : "Choose what you want to learn and how much time you have."}
          </p>
        </div>
        <button
          className="secondary"
          onClick={() => go(s.profile.onboarded ? "quests" : "profile")}
        >
          {s.profile.onboarded ? "Open quests" : "Set up profile"}{" "}
          <ArrowRight size={16} />
        </button>
      </section>
      <div className="stats">
        {stats.map((a, index) => (
          <div className="stat panel" key={a.title} data-tour-anchor={index === 0 ? "progress" : undefined}>
            <div className="stathead">
              <span className={"icon-tile " + a.tone}>
                <a.icon size={17} />
              </span>
              <span>{a.title}</span>
            </div>
            <strong>{a.value}</strong>
            <small>{a.hint}</small>
          </div>
        ))}
      </div>
      <div className="dashboard-grid">
        <section className="panel feature">
          <div className="cardhead">
            <span className="heading-icon">
              <Route size={19} />
            </span>
            <h2>Learning path</h2>
            <TextLink onClick={() => go("learn")}>Academy</TextLink>
          </div>
          <p className="card-sub">Your next stops in the finance academy.</p>
          <div className="pathlist">
            {worlds
              .slice(Math.min(world.id - 1, 9), Math.min(world.id - 1, 9) + 3)
              .map((w) => {
                const open = w.id === world.id,
                  passed = objectives.filter((item) => item.world === w.id).every((item) => achieved.has(item.id));
                return (
                  <button
                    key={w.id}
                    className={"pathrow " + (open ? "current" : "")}
                    onClick={() => {
                      sessionStorage.setItem("mq-open-world", String(w.id));
                      go("learn");
                    }}
                  >
                    <span className={"pathicon p" + (w.id % 3)}>
                      {w.id % 3 === 1 ? (
                        <Compass />
                      ) : w.id % 3 === 2 ? (
                        <Mountain />
                      ) : (
                        <Layers3 />
                      )}
                    </span>
                    <span className="grow">
                      <small>WORLD {String(w.id).padStart(2, "0")}</small>
                      <b>{w.name}</b>
                    </span>
                    {open ? (
                      <span className="pill">In progress</span>
                    ) : passed ? (
                      <Check size={15} />
                    ) : (
                      <ChevronRight size={15} />
                    )}
                  </button>
                );
              })}
          </div>
        </section>
        <section className="panel feature">
          <div className="cardhead">
            <span className="heading-icon">
              <TrendingUp size={19} />
            </span>
            <h2>Market watch</h2>
            <TextLink onClick={() => go("market")}>Exchange</TextLink>
          </div>
          <p className="card-sub">
            <i className="live-dot" /> Synthetic prices · virtual exchange
          </p>
          <div>
            {(s.watchlist.length
              ? s.market.filter((c) => s.watchlist.includes(c.symbol))
              : s.market
            )
              .slice(0, 3)
              .map((c, i) => (
                <button
                  className="tickerrow"
                  key={c.symbol}
                  onClick={() => {
                    sessionStorage.setItem("mq-symbol", c.symbol);
                    go("market");
                  }}
                >
                  <span className={"ticker-icon t" + i}>
                    {i === 0 ? (
                      <Layers3 size={18} />
                    ) : i === 1 ? (
                      <Zap size={18} />
                    ) : (
                      <TrendingUp size={18} />
                    )}
                  </span>
                  <span className="grow">
                    <b>{c.symbol}</b>
                    <small>{c.name}</small>
                  </span>
                  <Spark
                    values={c.bars.slice(-32).map((b) => b.close)}
                    color={c.change >= 0 ? "var(--mint)" : "var(--salmon)"}
                  />
                  <span className="tickerprice">
                    <b>{money(c.price, 2)}</b>
                    <small className={c.change >= 0 ? "up" : "down"}>
                      {c.change >= 0 ? "+" : ""}
                      {c.change.toFixed(2)}%
                    </small>
                  </span>
                </button>
              ))}
          </div>
        </section>
      </div>
      <div className="dashboard-grid">
        <section className="panel feature">
          <div className="cardhead">
            <span className="heading-icon">
              <Flag size={18} />
            </span>
            <h2>Daily quests</h2>
            <TextLink onClick={() => go("quests")}>View all</TextLink>
          </div>
          <button className="quickrow" onClick={() => start()}>
            <Target />
            <span className="grow">
              <b>{next.title}</b>
              <small>Complete a learning scenario</small>
            </span>
            <ChevronRight size={18} />
          </button>
          <button
            className="quickrow"
            onClick={() => {
              sessionStorage.setItem("mq-lab", s.studyPlan.lab);
              go("lab");
            }}
          >
            <Timer />
            <span className="grow">
              <b>{s.studyPlan.lab}</b>
              <small>Practise with the finance lab</small>
            </span>
            <ChevronRight size={18} />
          </button>
        </section>
        <section className="panel feature">
          <div className="cardhead">
            <span className="heading-icon">
              <Sparkles size={18} />
            </span>
            <h2>Explorer progress</h2>
          </div>
          <div className="level-line">
            <span>Level {level}</span>
            <b>{xp % 200} / 200 XP</b>
          </div>
          <progress max={200} value={xp % 200} />
          <button className="quickrow" onClick={() => go("quests")}>
            <Flag />
            <span className="grow">
              <b>Weekly learning challenge</b>
              <small>
                {Math.min(s.weeklyLessons, 3)}/3 objectives · {s.badges.length}
                /12 world badges
              </small>
            </span>
            <ChevronRight size={16} />
          </button>
          {revision && (
            <button
              className="quickrow"
              onClick={() => start(revision.objective)}
            >
              <BookOpen />
              <span className="grow">
                <b>Revise my weak topics</b>
                <small>
                  {objectives.find((o) => o.id === revision.objective)?.title}
                </small>
              </span>
              <ChevronRight size={16} />
            </button>
          )}
          {challenge && (
            <button className="quickrow" onClick={() => start(challenge.id, true)}>
              <Target />
              <span className="grow">
                <b>Give me a harder challenge</b>
                <small>{challenge.title}</small>
              </span>
              <ChevronRight size={16} />
            </button>
          )}
          <button className="quickrow" onClick={() => go("friends")}>
            <Map />
            <span className="grow">
              <b>Friends league</b>
              <small>
                {s.groups.length
                  ? s.groups.length + " private leagues"
                  : "Learn together in a private league"}
              </small>
            </span>
            <ArrowUpRight size={16} />
          </button>
        </section>
      </div>
    </>
  );
}
