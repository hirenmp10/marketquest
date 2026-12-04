"use client";

import { useEffect, useRef, useState } from "react";
import {
  knowledgeLevels, learningGoals, learningInterests, learningTimes,
  lessonDifficulties, onboardingChoices, readOnboarding, type OnboardingChoices,
} from "@/lib/onboarding";
import { money } from "@/lib/market";
import { useGame } from "./shared";
import { type View } from "./navigation";

const tour: { title: string; view: View; text: string; action?: string; anchor?: string }[] = [
  { title: "Welcome to MarketQuest", view: "home", text: "Learn personal finance, investing and business. Practise trading, complete daily challenges, earn XP and unlock new worlds. Everything in the virtual market is fictional and uses no real money." },
  { title: "Make it yours", view: "home", text: "Choose what to learn and how much time you want to spend. You can change your preferences later." },
  { title: "Dashboard", view: "home", text: "See your learning progress, streak, XP and virtual portfolio." },
  { title: "Academy", view: "learn", text: "Work through 12 learning worlds, unlock topics and use mastery assessments to revisit what needs practice." },
  { title: "Market simulator", view: "market", text: "Compare fictional companies and practise buying or selling using your virtual wallet." },
  { title: "Portfolio", view: "portfolio", text: "Compare your holdings, gains and losses, and see the cash available for your next decision." },
  { title: "Finance lab", view: "lab", text: "Use calculators to explore savings, compound interest and other money decisions." },
  { title: "Quests", view: "quests", text: "Find your daily challenge, revision and other practice activities." },
  { title: "Friends league", view: "friends", text: "Eligible adults can opt into a private learning league. Sharing is optional." },
  { title: "AI mentor", view: "mentor", text: "Ask for a plain-language explanation of a finance concept. Check its answers against the Academy." },
  { title: "Profile and settings", view: "profile", text: "Manage learning preferences, reminders, privacy and account security." },
  { title: "Try your first lesson", view: "learn", text: "Open the first available Academy lesson. Read the example and try the question when you’re ready.", action: "Go to the Academy", anchor: "lesson" },
  { title: "Explore your virtual wallet", view: "portfolio", text: "New learners begin with ₹1,00,000 in virtual cash. Open Portfolio to find your current available balance.", action: "View your portfolio", anchor: "wallet" },
  { title: "Explore a company and a sample trade", view: "market", text: "Pick a fictional company and inspect its chart. If one virtual share costs ₹100, three shares cost ₹300 before fees. Nothing is bought during this tour.", action: "Explore fictional companies", anchor: "company" },
  { title: "Find your next daily challenge", view: "quests", text: "Open Quests to find today’s practice and revision. Finish the tour whenever you’re ready.", action: "Open your quests", anchor: "daily" },
];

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
  const [choices, setChoices] = useState<OnboardingChoices>(() => {
    const defaults = {
      level: knowledgeLevels[0],
      goal: learningGoals[0],
      interests: [],
      minutes: learningTimes[1],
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
    if (progress.step < 2 || view !== step.view) return;
    const main = document.getElementById("main");
    if (!main) return;
    const navigation = [...document.querySelectorAll(`[data-tour-nav="${step.view}"]`)];
    navigation.forEach((element) => element.classList.add("tour-highlight"));
    let target: Element | null = null;
    const highlight = () => {
      const next = (step.anchor && main.querySelector(`[data-tour-anchor="${step.anchor}"]`)) || main.querySelector("h1");
      if (next === target) return;
      target?.classList.remove("tour-highlight");
      target = next;
      target?.classList.add("tour-highlight");
    };
    const observer = new MutationObserver(highlight);
    observer.observe(main, { subtree: true, childList: true });
    highlight();
    return () => {
      observer.disconnect();
      target?.classList.remove("tour-highlight");
      navigation.forEach((element) => element.classList.remove("tour-highlight"));
    };
  }, [progress.step, step.anchor, step.view, view]);

  async function save(status: typeof progress.status, next = progress.step) {
    const result = await cmd<{ conflict: boolean }>("onboarding", {
      revision: progress.revision, step: next, status,
      ...(progress.step === 1 ? { choices } : {}),
    });
    if (result?.result.conflict) {
      notify("The tour was updated on another device. Your saved step is now shown.");
    }
  }

  return (
    <aside className="tour-card panel" aria-labelledby="tour-title" onKeyDown={(event) => {
      if (event.key === "Escape" && !busy) void save("paused");
    }}>
      <div className="tour-kicker">
        <span>{progress.step < 2 ? "Get started" : progress.step < 11 ? "Explore MarketQuest" : "Try it yourself"}</span>
        <span>Step {progress.step + 1} of {tour.length}</span>
      </div>
      <progress aria-label="Onboarding progress" max={tour.length} value={progress.step + 1} />
      <h2 id="tour-title" ref={title} tabIndex={-1}>{step.title}</h2>
      <p>{step.text}</p>
      {progress.step === 1 && (
        <div className="form">
          <label>Financial knowledge<select value={choices.level} onChange={(e) => setChoices({ ...choices, level: e.target.value as OnboardingChoices["level"] })}>{knowledgeLevels.map((x) => <option key={x}>{x}</option>)}</select></label>
          <label>Learning goal<select value={choices.goal} onChange={(e) => setChoices({ ...choices, goal: e.target.value as OnboardingChoices["goal"] })}>{learningGoals.map((x) => <option key={x}>{x}</option>)}</select></label>
          <fieldset className="tour-interests"><legend>Interests</legend>{learningInterests.map((x) => <label key={x}><input type="checkbox" checked={choices.interests.includes(x)} onChange={(e) => setChoices({ ...choices, interests: e.target.checked ? [...choices.interests, x] : choices.interests.filter((item) => item !== x) })} /> {x}</label>)}</fieldset>
          <label>Daily learning time<select value={choices.minutes} onChange={(e) => setChoices({ ...choices, minutes: e.target.value as OnboardingChoices["minutes"] })}>{learningTimes.map((x) => <option key={x} value={x}>{x} minutes</option>)}</select></label>
          <label>Starting lesson difficulty<select value={choices.difficulty} onChange={(e) => setChoices({ ...choices, difficulty: e.target.value as OnboardingChoices["difficulty"] })}>{lessonDifficulties.map((x) => <option key={x}>{x}</option>)}</select></label>
        </div>
      )}
      {step.action && <button type="button" className="secondary" onClick={() => go(step.view)}>{step.action}</button>}
      {progress.step === 12 && <p><strong>{money(cash)}</strong> available in your virtual wallet.</p>}
      <div className="tour-controls">
        <button type="button" disabled={busy || progress.step === 0} onClick={() => void save("active", progress.step - 1)}>Back</button>
        <button type="button" disabled={busy} onClick={() => void save("paused")}>Exit for now</button>
        <button type="button" disabled={busy} onClick={() => void save("skipped")}>Skip tour</button>
        {progress.step === tour.length - 1
          ? <button type="button" className="primary" disabled={busy} onClick={() => void save("complete")}>Finish</button>
          : <button type="button" className="primary" disabled={busy} onClick={() => void save("active", progress.step + 1)}>Next</button>}
      </div>
    </aside>
  );
}
