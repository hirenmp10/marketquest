"use client";
import PushSettings, { disconnectBrowserPush } from "./PushSettings";
import { explorerAvatars, avatarXp } from "@/lib/curriculum";
import { learningContexts, learningGoals, learningTimes, lessonDifficulties } from "@/lib/onboarding";
import { useState } from "react";
import { Moon, Sun, Save, ShieldCheck } from "lucide-react";
import { useGame, PageHead, Dialog, Chip } from "./shared";
import { getAuth } from "./auth";
import AuthPanel from "./AuthPanel";
import InstallGuide from "./InstallGuide";
export default function Profile({
  theme,
  toggle,
}: {
  theme: string;
  toggle: () => void;
}) {
  const { s, go, cmd, notify, busy, installApp, standalone } = useGame(),
    p = s.profile.preferences;
  const [zone, setZone] = useState(p.zone || "Asia/Kolkata"),
    [quietFrom, setQuietFrom] = useState(p.quietFrom || "21:00"),
    [quietUntil, setQuietUntil] = useState(p.quietUntil || "08:00"),
    [emailRemind, setEmailRemind] = useState(Boolean(p.emailRemind));
  const [name, setName] = useState(s.profile.name),
    [level, setLevel] = useState(p.level || "Beginner"),
    [goal, setGoal] = useState(p.goal || "Manage my allowance"),
    [minutes, setMinutes] = useState(p.minutes || "20"),
    [context, setContext] = useState(p.context || learningContexts[0]),
    [difficulty, setDifficulty] = useState(p.difficulty || lessonDifficulties[1]),
    [reminder, setReminder] = useState(p.reminder || "18:00"),
    [remind, setRemind] = useState(p.remind === "on"),
    [topics, setTopics] = useState(p.topics || ""),
    [adult, setAdult] = useState(!!s.profile.adult),
    [share, setShare] = useState(!!s.profile.share),
    [shareAchievements, setShareAchievements] = useState(Boolean(p.shareAchievements)),
    [assessment, setAssessment] = useState(p.assessment || "skip"),
    [avatar, setAvatar] = useState(p.avatar || "Compass"),
    [del, setDel] = useState(false),
    [confirm, setConfirm] = useState("");
  return (
    <>
      <PageHead
        eyebrow="EXPLORER PROFILE"
        title={
          s.profile.onboarded ? "Profile & settings" : "Set up your adventure"
        }
        sub="Choose your pace and make the academy yours. A nickname is enough."
      />
      <div className="dashboard-grid">
        <form
          className="panel feature form"
          onSubmit={async (e) => {
            e.preventDefault();
            if (
              await cmd("profile", {
                name,
                level,
                goal,
                minutes,
                context,
                difficulty,
                reminder,
                remind,
                zone,
                quietFrom,
                quietUntil,
                emailRemind: !s.privateLearning && emailRemind,
                topics,
                adult: !s.privateLearning && adult,
                share: !s.privateLearning && share,
                shareAchievements: !s.privateLearning && share && shareAchievements,
                assessment,
                avatar,
              })
            )
              notify("Learning profile saved");
          }}
        >
          <h2>Learning preferences</h2>
          <label>
            Display name
            <input
              data-tour-anchor="preferences"
              value={name}
              onChange={(e) => setName(e.target.value)}
              minLength={2}
              maxLength={32}
              required
            />
          </label>
          <label>
            Knowledge level
            <select value={level} onChange={(e) => setLevel(e.target.value)}>
              {["Beginner", "Some experience", "Confident"].map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
          </label>
          <label>
            Learning goal
            <select value={goal} onChange={(e) => setGoal(e.target.value)}>
              {learningGoals.map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
          </label>
          <label>
            Daily learning time
            <select
              value={minutes}
              onChange={(e) => setMinutes(e.target.value)}
            >
              {learningTimes.map((x) => (
                <option value={x} key={x}>
                  {x} minutes
                </option>
              ))}
            </select>
          </label>
          <label>
            Example settings
            <select value={context} onChange={(e) => setContext(e.target.value)}>
              {learningContexts.map((value) => <option key={value}>{value}</option>)}
            </select>
          </label>
          <label>
            Practice preference
            <select value={difficulty} onChange={(e) => setDifficulty(e.target.value)}>
              {lessonDifficulties.map((value) => <option key={value}>{value}</option>)}
            </select>
          </label>
          <label>
            Topics of interest
            <input
              maxLength={160}
              value={topics}
              onChange={(e) => setTopics(e.target.value)}
              placeholder="Budgeting, banking, economics…"
            />
          </label>
          <label>
            Starting assessment · When an allowance falls, what comes first?
            <select
              value={assessment}
              onChange={(e) => setAssessment(e.target.value)}
            >
              <option value="skip">Skip for now</option>
              <option value="essentials">Set aside essential expenses</option>
              <option value="borrow">Borrow to maintain all spending</option>
            </select>
          </label>
          <label>
            Explorer avatar
            <select value={avatar} onChange={(e) => setAvatar(e.target.value)}>
              {explorerAvatars.map((x) => (
                <option key={x} value={x} disabled={s.xp < avatarXp[x]}>
                  {x}
                  {s.xp < avatarXp[x] ? " · " + avatarXp[x] + " XP" : ""}
                </option>
              ))}
            </select>
          </label>
          <label className="check">
            <input
              type="checkbox"
              checked={remind}
              onChange={(e) => setRemind(e.target.checked)}
            />
            Daily in-app lesson reminder
          </label>
          <label>
            Reminder time
            <input
              type="time"
              value={reminder}
              required
              onChange={(e) => setReminder(e.target.value)}
            />
          </label>
          <label>
            Time zone
            <select value={zone} onChange={(e) => setZone(e.target.value)}>
              {[
                "Asia/Kolkata",
                "Asia/Singapore",
                "Europe/London",
                "America/New_York",
                "UTC",
              ].map((z) => (
                <option key={z}>{z}</option>
              ))}
            </select>
          </label>
          <div className="dashboard-grid">
            <label>
              Quiet hours start
              <input
                type="time"
                required
                value={quietFrom}
                onChange={(e) => setQuietFrom(e.target.value)}
              />
            </label>
            <label>
              Quiet hours end
              <input
                type="time"
                required
                value={quietUntil}
                onChange={(e) => setQuietUntil(e.target.value)}
              />
            </label>
          </div>
          {s.mode === "hosted" && !s.privateLearning && (
            <label className="check">
              <input
                type="checkbox"
                checked={emailRemind}
                disabled={!adult || !remind}
                onChange={(e) => setEmailRemind(e.target.checked)}
              />
              Also send opted-in reminders by email when configured
            </label>
          )}
          {s.privateLearning ? (
            <p>
              {s.privateLearning === "guardian"
                ? "This guardian-managed workspace keeps learning and virtual trading private."
                : "League sharing requires adult eligibility verified by the MarketQuest operator."}
            </p>
          ) : <>
          <label className="check">
            <input
              type="checkbox"
              checked={adult}
              onChange={(e) => {
                setAdult(e.target.checked);
                if (!e.target.checked) setShare(false);
              }}
            />
            I am 18 or older
          </label>
          <label className="check">
            <input
              type="checkbox"
              checked={share}
              disabled={!adult}
              onChange={(e) => setShare(e.target.checked)}
            />
            Share my nickname and learning points in joined private leagues
          </label>
          <label className="check">
            <input type="checkbox" disabled={!share} checked={share && shareAchievements}
              onChange={(event) => setShareAchievements(event.target.checked)} />
            Share my world badge count with my leagues
          </label>
          {s.profile.share && !share ? (
            <p>Saving withdraws your membership and closes leagues you own.</p>
          ) : null}
          </>}
          <button className="primary" disabled={busy}>
            <Save size={16} />
            Save profile
          </button>
        </form>
        <div>
          <PushSettings />
          <section className="panel feature">
            <h2>Workspace</h2>
            <Chip>
              {s.mode === "preview"
                ? "Private preview"
                : s.mode === "local"
                  ? "Local guest demo"
                  : "Hosted account"}
            </Chip>
            <p>
              {s.mode !== "hosted"
                ? "Progress belongs to this browser session and is stored in the local server database."
                : "Your progress belongs to your authenticated account."}
            </p>
            <button className="secondary" onClick={toggle}>
              {theme === "dark" ? <Sun size={16} /> : <Moon size={16} />}Use{" "}
              {theme === "dark" ? "light" : "dark"} mode
            </button>
          </section>
          <section className="panel feature">
            <InstallGuide standalone={standalone} install={installApp} />
          </section>
          <section className="panel feature">
            <h2>
              <ShieldCheck size={17} /> Account controls
            </h2>
            {s.mode === "hosted" && (
              <>
                <AuthPanel changePassword onDone={() => location.reload()} />
                <button
                  onClick={async () => {
                    try {
                      const auth = await getAuth();
                      if (!auth) throw new Error("Missing authentication");
                      const { error } = await auth.auth.signOut({
                        scope: "local",
                      });
                      if (error) throw error;
                    } catch {
                      notify("Couldn’t sign out. Try again.");
                    }
                  }}
                >
                  Sign out
                </button>
              </>
            )}
            <button type="button" onClick={() => go("help")}>Help & User Guide</button>
            <p>
              Deleting your profile removes learning records, holdings and
              leagues you own.
            </p>
            <button className="secondary danger" onClick={() => setDel(true)}>
              Delete account
            </button>
          </section>
        </div>
      </div>
      {del && (
        <Dialog title="Delete your account?" close={() => setDel(false)}>
          <p>
            This permanently deletes your workspace records. Type DELETE to
            continue.
          </p>
          <input
            aria-label="Deletion confirmation"
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
          />
          <button
            className="secondary danger"
            disabled={confirm !== "DELETE" || busy}
            onClick={async () => {
              if (await cmd("delete", confirm)) {
                const auth = await getAuth();
                await disconnectBrowserPush(cmd).catch(() => {});
                await auth?.auth.signOut();
                location.reload();
              }
            }}
          >
            Permanently delete
          </button>
        </Dialog>
      )}
    </>
  );
}
