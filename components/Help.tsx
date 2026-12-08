"use client";

import { useContext, useState } from "react";
import { readOnboarding } from "@/lib/onboarding";
import { Context, PageHead } from "./shared";

const guide = [
  { title: "Getting started", entries: [
    ["Create an account", "Choose Create account, enter your email and a password, confirm that you meet the age and consent requirements, and open the verification email before signing in. In an invitation-only workspace, use an approved identity."],
    ["Google sign-in", "If Continue with Google is available, select the age-and-consent checkbox, then use the Google account approved for this workspace. To keep an existing learner, choose the verified address already associated with your account. Complete the Google flow in the same browser."],
    ["Email and password", "Use the verified email you registered with. Sign out before switching accounts, especially on a shared device. Your learner progress is saved to your account."],
    ["Recover your account", "Choose Forgot password? and follow the email link in your browser. Open the newest link if an older link has expired. Check spam and verify the address if the email is missing."],
    ["Install on Android or iPhone", "On Android, open MarketQuest in Chrome and choose Install app. If Chrome shows Add to Home screen first, choose Install when offered. Open the new app icon. If you still see browser controls, check whether you opened the old APK launcher or a browser shortcut. On iPhone, open MarketQuest in Safari, tap Share, then Add to Home Screen. Turn on Open as Web App if it appears, then tap Add. Sign in with the same account to see your saved progress. Account activity requires a connection."],
  ] },
  { title: "Learning and practice", entries: [
    ["Find your way around", "Use Home, Learn, Market, Coach and More on any screen. Academy and Daily practice & quests are inside Learn. Exchange and Portfolio & orders are inside Market. More opens the Finance lab, settings, help and eligible private leagues. Use the bell for notifications."],
    ["Dashboard and Academy", "See XP, completed lessons, streak and available virtual cash on the dashboard. Explore any of the 12 worlds. The optional placement check recommends a starting point. Two correct answers on a topic in its world assessment can mark that skill mastered without working through earlier lessons."],
    ["Placement and mastery", "In Academy, choose Take the placement check to get a recommendation. You can also choose Start from the basics or open any topic directly. Placement checks award no XP. A world mastery assessment can earn its badge and XP once."],
    ["Difficulty, hints and revision", "Every eligible learner can choose Foundation, Practice, Mastery or Expert in any lesson. Your recommended level is based on your answers in that topic. In a lesson, use Explain this more simply, Show another example or Show a hint if you need help. Mistakes and missed days leave earned mastery intact."],
    ["Daily practice and Finance Coach", "Quests has a short core practice and separate optional exploration. It revisits recent unresolved mistakes and due topics. Coach uses reviewed curriculum references. In an annual-interest calculation, try changing one input or asking why the next row grows. Context stays in the open conversation. In Difficulty and privacy, you can choose a level or allow Coach to use your learning history or virtual portfolio summary."],
    ["Placement and evidence", "In Academy, the optional placement check starts in topics you select and recommends a level for each. It awards no XP or mastery. The progress guide distinguishes opening a lesson, completing it, answering with help, applying an idea independently, earning mastery, and confirming it after a delay. Open any level whenever you are ready to explore it."],
    ["Map and adventures", "Expand the world map to jump to an Academy skill tree. In Quests, open a financial adventure or a multi-topic boss review. Decisions use fictional values and leave account balances and XP untouched. Try the interest sliders to compare ending balances."],
    ["Learning preferences", "Choose your goals, 5–30 minutes of study time and the kind of examples you relate to in Profile & settings. Example settings do not limit what you can learn. Restart the tour from this guide any time."],
  ] },
  { title: "Virtual money", entries: [
    ["Market simulator and Portfolio", "New learners begin with ₹1,00,000 in fictional funds. Explore companies, inspect charts and choose your own virtual buy or sell orders. Portfolio shows available cash, positions, gains and losses. Open the fictional event and the price-drop example to see how a position could change. No trades use real money."],
    ["Finance lab", "Use calculators to compare savings, loan and investment scenarios. Results illustrate assumptions and do not predict actual returns."],
  ] },
  { title: "Community and account security", entries: [
    ["Share or join a private league", "Open More to share the permanent app link through your phone, the clipboard or a QR code. A league owner can share, replace or revoke a private invitation. The link never grants membership by itself. A verified adult must opt in and confirm joining. On another device, reopen the original invitation if it is absent after sign-in."],
    ["Phone notifications", "In Profile & settings, eligible adults can check availability, choose categories, connect each device and send a test. iPhone delivery requires an app launched from its Home Screen icon and compatible iOS. Settings include quiet hours, time zone and a preferred time. The free daily scheduler runs around 18:30–19:29 IST. A reminder may be skipped when its conditions do not fit that run. Turning off all devices ends background delivery."],
    ["Friends league", "Eligible adults can opt into private learning leagues. The weekly group target combines a knowledge quiz and a fictional budget. Trading volume earns no credit. Review sharing preferences before joining."],
    ["Profile, privacy and sign-out", "Manage study preferences, reminders, sharing, passwords and sign-out in Profile & settings. Use Terms & privacy for information about what the workspace stores."],
  ] },
];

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
      <div className="guide-results" aria-live="polite">
        {!sections.length && <p>No matching articles. Try a shorter search.</p>}
        {sections.map(({ title, entries }) => (
          <section className="panel feature guide-section" key={title}>
            <h2>{title}</h2>
            {entries.map(([heading, body]) => <details key={heading} open={terms.length ? true : undefined}><summary>{heading}</summary><p>{body}</p></details>)}
          </section>
        ))}
      </div>
    </>
  );
}
