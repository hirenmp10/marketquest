"use client";

import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { CircleHelp } from "lucide-react";
import { useGame } from "./shared";
import { type View } from "./navigation";
import { useTourSpotlight } from "./useTourSpotlight";

type Step = { view: View; anchor: string; text: string };
const guides = {
  navigation: { title: "Find your way around", entry: "home", steps: [
    { view: "home", anchor: "primary-home", text: "Home shows saved XP, streak and your next activity. Try Home in the main navigation." },
    { view: "learn", anchor: "primary-learn", text: "Learn contains the Academy and Daily practice & quests. Try switching between those two tabs." },
    { view: "market", anchor: "primary-market", text: "Market has the fictional Exchange and Portfolio & orders. Switch between them to compare quotes and your own positions." },
    { view: "mentor", anchor: "primary-mentor", text: "Ask Coach a curriculum question, then try a simpler explanation or another example." },
    { view: "more", anchor: "primary-more", text: "More opens the Finance Lab, Profile & settings, Help and any private leagues available to you." },
  ] },
  academy: { title: "Choose a lesson and difficulty", entry: "learn", steps: [
    { view: "learn", anchor: "atlas", text: "Open Explore the 12-world map and tap a world to see its skills. Your recommendation is a starting point. All worlds are available." },
    { view: "learn", anchor: "lesson", text: "Open a skill, then try its Lesson difficulty menu. Choose Foundation, Practice, Mastery or Expert, and close the lesson to continue this tutorial." },
  ] },
  adventure: { title: "Try a financial adventure", entry: "quests", steps: [
    { view: "quests", anchor: "adventure", text: "Pick a case such as Run a small shop. Select Start adventure and compare the decision with the case’s cash limits. Finish or close the case to continue the tutorial." },
    { view: "quests", anchor: "daily", text: "Compare this with the daily core practice. Boss reviews join several cases, and adventure decisions leave cash and XP unchanged." },
  ] },
  wallet: { title: "Read the virtual wallet and portfolio", entry: "market", steps: [
    { view: "market", anchor: "company", text: "Select a fictional company and read a quote. You can explore the trade ticket. An order only goes through if you submit it yourself." },
    { view: "portfolio", anchor: "wallet", text: "Look at available cash, holdings, gains and losses, and recent orders. A quoted price change can affect your positions. This is all simulated money." },
  ] },
  notifications: { title: "Connect phone notifications", entry: "profile", steps: [
    { view: "profile", anchor: "notification-categories", text: "On a supported device and verified adult account, choose categories you want and select Check device availability. Any browser permission choice is yours." },
    { view: "profile", anchor: "notification-actions", text: "If available, select Connect device and save categories. You can test a connected device now or choose Test with the app closed and check the tray after about 15 seconds." },
  ] },
  sharing: { title: "Share MarketQuest", entry: "more", steps: [
    { view: "more", anchor: "share-app", text: "Try the native share option, copy the public link or show the QR code. Open a separate private league invitation only if you are eligible and want to join." },
  ] },
} satisfies Record<string, { title: string; entry: View; steps: Step[] }>;

type Guide = keyof typeof guides;
type Progress = { id: Guide; step: number };
const key = "mq-feature-tutorials";
const TutorialContext = createContext<{ steps: Partial<Record<Guide, number>>; start: (id: Guide, step?: number) => void; permitted: boolean } | null>(null);

export function TutorialOptions() {
  const tutorial = useContext(TutorialContext);
  if (!tutorial) return null;
  return <section className="panel feature tutorial-options">
    <h2>Interactive tutorials</h2>
    {Object.entries(guides).map(([name, { title }]) => {
      const id = name as Guide;
      const saved = tutorial.steps[id];
      if (id === "notifications" && !tutorial.permitted) return null;
      return <div key={id} className="tour-controls">
        <button type="button" className="secondary" onClick={() => tutorial.start(id, saved)}>
          {saved === undefined ? "Start · " : "Resume · "}{title}
        </button>
        {saved !== undefined && <button type="button" onClick={() => tutorial.start(id, 0)}>Restart · {title}</button>}
      </div>;
    })}
  </section>;
}

export default function ContextualGuide({ view, hasWelcomeTour, children }: { view: View; hasWelcomeTour: boolean; children: ReactNode }) {
  const { go, s } = useGame();
  const [active, setActive] = useState<Progress>();
  const [steps, setSteps] = useState<Partial<Record<Guide, number>>>(() => {
    try {
      const stored = JSON.parse(sessionStorage.getItem(key) ?? "{}");
      return Object.fromEntries(Object.entries(guides).flatMap(([id, { steps }]) =>
        Number.isInteger(stored?.[id]) && stored[id] >= 0 && stored[id] < steps.length ? [[id, stored[id]]] : []));
    } catch { return {}; }
  });
  const permitted = !s.privateLearning;
  const id = (Object.keys(guides) as Guide[]).find((name) => guides[name].entry === view && (name !== "notifications" || permitted));
  const step = active && guides[active.id].steps[active.step];
  const spotlight = useRef<HTMLDivElement>(null);
  const panel = useRef<HTMLElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const show = Boolean(active && step && !hasWelcomeTour);
  useTourSpotlight(show && step?.view === view ? step.anchor : undefined, spotlight, panel);
  useEffect(() => {
    if (show && step?.view === view) heading.current?.focus({ preventScroll: true });
  }, [show, step, view]);

  function start(id: Guide, index = 0) {
    if (hasWelcomeTour || (id === "notifications" && !permitted)) return;
    setActive({ id, step: index });
    go(guides[id].steps[index].view);
  }
  function change(status: "pause" | "clear", progress: Progress) {
    const next = { ...steps };
    if (status === "pause") next[progress.id] = progress.step;
    else delete next[progress.id];
    try { sessionStorage.setItem(key, JSON.stringify(next)); } catch { /* optional local resume */ }
    setSteps(next);
    setActive(undefined);
  }

  return <TutorialContext.Provider value={{ steps, start, permitted }}>
    {children}
    {!hasWelcomeTour && !active && id && <button type="button" className="textlink feature-tutorial-link" onClick={() => start(id, steps[id])}>
      <CircleHelp size={15} aria-hidden="true" /> {steps[id] === undefined ? "Tutorial" : "Resume tutorial"} · {guides[id].title}
    </button>}
    {show && active && step && <>
      <div ref={spotlight} className="tour-spotlight" aria-hidden="true" hidden />
      <aside ref={panel} className="tour-card panel" aria-labelledby="feature-tour-title" onKeyDown={(event) => {
        if (event.key === "Escape") change("pause", active);
      }}>
        <div className="tour-kicker"><span>Interactive tutorial</span><span>Step {active.step + 1} of {guides[active.id].steps.length}</span></div>
        <progress aria-label="Tutorial progress" value={active.step + 1} max={guides[active.id].steps.length} />
        <h2 id="feature-tour-title" tabIndex={-1} ref={heading}>{guides[active.id].title}</h2>
        <p>{step.text}</p>
        <div className="tour-controls">
          {active.step > 0 && <button type="button" onClick={() => start(active.id, active.step - 1)}>Back</button>}
          <button type="button" onClick={() => change("pause", active)}>Pause</button>
          <button type="button" onClick={() => change("clear", active)}>Skip tutorial</button>
          {view !== step.view && <button type="button" onClick={() => go(step.view)}>Return to this step</button>}
          {active.step + 1 < guides[active.id].steps.length
            ? <button type="button" className="primary" onClick={() => start(active.id, active.step + 1)}>Next</button>
            : <button type="button" className="primary" onClick={() => change("clear", active)}>Finish</button>}
        </div>
      </aside>
    </>}
  </TutorialContext.Provider>;
}
