"use client";

import { useEffect, useRef, useState } from "react";
import {
  knowledgeLevels, learningContexts, learningGoals, learningInterests, learningTimes,
  lessonDifficulties, onboardingChoices, readOnboarding, type OnboardingChoices,
} from "@/lib/onboarding";
import { money } from "@/lib/market";
import { Island, useGame } from "./shared";
import { type View } from "./navigation";

const tour: { title: string; view: View; text: string; action?: string; anchor?: string }[] = [
  { title: "Welcome to MarketQuest", view: "home", text: "Learn personal finance, investing and business. Practise trading, complete daily challenges, earn XP and explore all 12 worlds. Everything in the virtual market is fictional and uses no real money." },
  { title: "Make it yours", view: "home", text: "Choose what to learn and how much time you want to spend. You can change your preferences later." },
  { title: "Dashboard", anchor: "progress", view: "home", text: "See your learning progress, streak, XP and virtual portfolio." },
  { title: "Academy", anchor: "worlds", view: "learn", text: "Explore 12 learning worlds. Try an optional placement check or start with a foundational lesson." },
  { title: "Market simulator", anchor: "market-chart", view: "market", text: "Compare fictional companies and practise buying or selling using your virtual wallet." },
  { title: "Portfolio", anchor: "wallet", view: "portfolio", text: "Compare your holdings, gains and losses, and see the cash available for your next decision." },
  { title: "Finance lab", anchor: "calculators", view: "lab", text: "Use calculators to explore savings, compound interest and other money decisions." },
  { title: "Quests", anchor: "daily", view: "quests", text: "In Learn, switch to Daily practice & quests for revision and activities." },
  { title: "Friends league", anchor: "friends", view: "friends", text: "Eligible adults can opt into a private learning league. Sharing is optional." },
  { title: "Finance Coach", anchor: "mentor", view: "mentor", text: "Open Coach to ask about a concept or practise a specific skill. Answers draw on the reviewed curriculum." },
  { title: "Profile and settings", anchor: "preferences", view: "profile", text: "Open More, then Profile & settings, to manage learning preferences, reminders and account security." },
  { title: "Try your first lesson", view: "learn", text: "Choose the highlighted lesson in Money Explorer. Read the example and try the question when you’re ready.", action: "Go to the Academy", anchor: "lesson" },
  { title: "Explore your virtual wallet", view: "portfolio", text: "The starting ₹1,00,000 is practice money. Find Available cash, then compare it with the value of your holdings.", action: "View your portfolio", anchor: "wallet" },
  { title: "Explore a company and a sample trade", view: "market", text: "Select the highlighted company and inspect its price chart. In the trade ticket, selecting Buy and entering three shares at ₹100 would preview a ₹300 cost before fees. Only submitting an order places a virtual trade.", action: "Explore fictional companies", anchor: "company" },
  { title: "Find your next daily challenge", view: "quests", text: "See where today’s practice and revision live. Finish to open the Academy and choose your recommended lesson.", action: "Open your quests", anchor: "daily" },
  { title: "Help & User Guide", view: "help", text: "Use guide search to find instructions for trading, learning, sign-in or installation. You can restart this tour here.", anchor: "guide-search" },
];

// Keep the saved step identifiers stable for learners on the earlier tour.
const routeOrder = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 15, 11, 12, 13, 14];

export default function Onboarding({ view }: { view: View }) {
  const { s, go, cmd, busy, notify } = useGame();
  const progress = readOnboarding(s.profile.preferences.onboarding);
  if (progress?.status !== "active") return null;
  return <TourStep key={progress.step + "/" + progress.revision} progress={progress} view={view} go={go} cmd={cmd} busy={busy} notify={notify} preferences={s.profile.preferences} cash={s.wallet.available} />;
}

function TourStep({ progress, view, preferences, cash, go, cmd, busy, notify }: {
  progress: NonNullable<ReturnType<typeof readOnboarding>>;
  view: View;
  preferences: Record<string, string>;
  cash: number;
} & Pick<ReturnType<typeof useGame>, "go" | "cmd" | "busy" | "notify">) {
  const step = tour[progress.step];
  const title = useRef<HTMLHeadingElement>(null);
  const spotlight = useRef<HTMLDivElement>(null);
  const card = useRef<HTMLElement>(null);
  const position = routeOrder.indexOf(progress.step);
  const introduction = progress.step < 2;
  const [choices, setChoices] = useState<OnboardingChoices>(() => {
    const defaults = {
      level: knowledgeLevels[0],
      goal: learningGoals[0],
      interests: [],
      minutes: "20" as const,
      context: learningContexts[0],
      difficulty: lessonDifficulties[1],
    };
    const fromProfile = onboardingChoices.safeParse({
      ...defaults,
      ...Object.fromEntries(Object.keys(defaults).filter((key) => key in preferences).map((key) => [key, preferences[key]])),
      interests: learningInterests.filter((item) => preferences.topics?.split(", ").includes(item)),
    });
    return fromProfile.success ? fromProfile.data : defaults;
  });

  useEffect(() => {
    title.current?.focus({ preventScroll: true });
    if (progress.step >= 2) go(step.view);
  }, [go, progress.step, step.view]);

  useEffect(() => {
    const light = spotlight.current;
    const panel = card.current;
    if (!light || !panel || introduction || view !== step.view) return;
    const main = document.getElementById("main");
    if (!main) return;
    let target: HTMLElement | null = null;
    const positionSpotlight = () => {
      const rect = target?.getBoundingClientRect();
      if (!rect || rect.bottom < 0 || rect.top >= window.innerHeight) {
        light.hidden = true;
        return;
      }
      const left = Math.max(2, rect.left - 5);
      const top = Math.max(2, rect.top - 5);
      const right = Math.min(window.innerWidth - 2, rect.right + 5);
      const bottom = Math.min(window.innerHeight - 2, rect.bottom + 5);
      if (right <= left || bottom <= top) {
        light.hidden = true;
        return;
      }
      light.hidden = false;
      Object.assign(light.style, {
        left: left + "px", top: top + "px",
        width: right - left + "px", height: bottom - top + "px",
      });
      panel.dataset.placement = bottom > window.innerHeight * .58 && top > panel.offsetHeight + 18 ? "top" : "bottom";
    };
    const resize = new ResizeObserver(positionSpotlight);
    const highlight = () => {
      const next = main.querySelector<HTMLElement>(
        `[data-tour-anchor="${step.anchor}"]`,
      ) ?? main.querySelector<HTMLElement>("h1");
      if (next !== target) {
        resize.disconnect();
        target = next;
        if (target) {
          resize.observe(target);
          const rect = target.getBoundingClientRect();
          if (rect.top < 65 || rect.bottom > window.innerHeight - panel.offsetHeight - 22)
            target.scrollIntoView({ block: "center", behavior: "instant" });
        }
      }
      positionSpotlight();
    };
    const observer = new MutationObserver(highlight);
    observer.observe(main, { subtree: true, childList: true });
    window.addEventListener("scroll", positionSpotlight, true);
    window.addEventListener("resize", positionSpotlight);
    highlight();
    return () => {
      observer.disconnect();
      resize.disconnect();
      window.removeEventListener("scroll", positionSpotlight, true);
      window.removeEventListener("resize", positionSpotlight);
      light.hidden = true;
    };
  }, [introduction, step.anchor, step.view, view]);

  async function save(status: typeof progress.status, next = progress.step) {
    const result = await cmd<{ conflict: boolean }>("onboarding", {
      revision: progress.revision, step: next, status,
      ...(progress.step === 1 ? { choices } : {}),
    });
    if (result?.result.conflict) {
      notify("The tour was updated on another device. Your saved step is now shown.");
    } else if (result && status === "complete") {
      go("learn");
    }
  }

  return (
    <>
    {!introduction && <div ref={spotlight} className="tour-spotlight" aria-hidden="true" hidden />}
    <aside ref={card} className={introduction ? "tour-card tour-intro panel" : "tour-card panel"} aria-labelledby="tour-title" onKeyDown={(event) => {
      if (event.key === "Escape" && !busy) void save("paused");
    }}>
      <div className="tour-kicker">
        <span>{progress.step < 2 ? "Get started" : position < 12 ? "Explore MarketQuest" : "Try it yourself"}</span>
        <span>Step {position + 1} of {tour.length}</span>
      </div>
      <progress aria-label="Onboarding progress" max={tour.length} value={position + 1} />
      <h2 id="tour-title" ref={title} tabIndex={-1}>{step.title}</h2>
      <p>{step.text}</p>
      {progress.step === 0 && (
        <div className="tour-welcome">
          <div className="tour-island" aria-hidden="true"><Island index={0} /></div>
          <dl>
            <dt>Learn a little each day</dt><dd>Short lessons and challenges turn ideas like saving and investing into decisions you can practise.</dd>
            <dt>Build your XP</dt><dd>Complete lessons to earn XP and master topics as you open 12 learning worlds.</dd>
            <dt>Start with ₹1,00,000 virtual cash</dt><dd>Explore fictional companies and practise trades without risking real money.</dd>
          </dl>
        </div>
      )}
      {progress.step === 1 && (
        <div className="form">
          <label>Financial knowledge<select value={choices.level} onChange={(e) => setChoices({ ...choices, level: e.target.value as OnboardingChoices["level"] })}>{knowledgeLevels.map((x) => <option key={x}>{x}</option>)}</select></label>
          <label>Learning goal<select value={choices.goal} onChange={(e) => setChoices({ ...choices, goal: e.target.value as OnboardingChoices["goal"] })}>{learningGoals.map((x) => <option key={x}>{x}</option>)}</select></label>
          <fieldset className="tour-interests"><legend>Interests</legend>{learningInterests.map((x) => <label key={x}><input type="checkbox" checked={choices.interests.includes(x)} onChange={(e) => setChoices({ ...choices, interests: e.target.checked ? [...choices.interests, x] : choices.interests.filter((item) => item !== x) })} /> {x}</label>)}</fieldset>
          <label>Daily learning time<select value={choices.minutes} onChange={(e) => setChoices({ ...choices, minutes: e.target.value as OnboardingChoices["minutes"] })}>{learningTimes.map((x) => <option key={x} value={x}>{x} minutes</option>)}</select></label>
          <label>Practice preference<select value={choices.difficulty} onChange={(e) => setChoices({ ...choices, difficulty: e.target.value as OnboardingChoices["difficulty"] })}>{lessonDifficulties.map((x) => <option key={x}>{x}</option>)}</select></label>
          <label>Example settings<select value={choices.context} onChange={(e) => setChoices({ ...choices, context: e.target.value as OnboardingChoices["context"] })}>{learningContexts.map((x) => <option key={x}>{x}</option>)}</select></label>
        </div>
      )}
      {step.action && <button type="button" className="secondary" onClick={() => go(step.view)}>{step.action}</button>}
      {progress.step === 12 && <p><strong>{money(cash)}</strong> available in your virtual wallet.</p>}
      <div className="tour-controls">
        {position > 0 && <button type="button" disabled={busy} onClick={() => void save("active", routeOrder[position - 1])}>Back</button>}
        <button type="button" disabled={busy} onClick={() => void save("paused")}>Exit for now</button>
        <button type="button" disabled={busy} onClick={() => void save("skipped")}>{position === 0 ? "Skip Introduction" : "Skip tour"}</button>
        {position === tour.length - 1
          ? <button type="button" className="primary" disabled={busy} onClick={() => void save("complete")}>Finish</button>
          : <button type="button" className="primary" disabled={busy} onClick={() => void save("active", routeOrder[position + 1])}>{position === 0 ? "Begin My Adventure" : "Next"}</button>}
      </div>
    </aside>
    </>
  );
}
