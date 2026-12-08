"use client";
import { useEffect, useState } from "react";
import { Shield, ArrowRight, Users, Plus } from "lucide-react";
import { useGame, PageHead, Dialog, Chip } from "./shared";
import ShareLink from "./ShareLink";
import { captureInvitation, forgetInvitation, saveInvitation } from "./invitation";
import GroupChallenge from "./GroupChallenge";
export default function Friends() {
  const { s, cmd, notify, go } = useGame(),
    [create, setCreate] = useState(""),
    [join, setJoin] = useState(""),
    [blocking, setBlocking] = useState<{ group: string; member: string } | null>(null),
    [leaving, setLeaving] = useState("");
  useEffect(() => {
    const saved = captureInvitation();
    if (saved) queueMicrotask(() => setJoin(saved));
  }, []);
  return (
    <>
      <PageHead
        eyebrow="LEARNING COMMUNITY"
        title="Friends league"
        sub="Practise together in private groups and celebrate learning progress."
      />
      {!s.leagueSharing ? (
        <section className="panel feature">
          <Shield />
          <h2>Choose what you share</h2>
          <p>
            Private leagues are available to verified adults who opt in.
            Members see your nickname and weekly learning points. A pending link can be used once your access is approved.
          </p>
          <button className="primary" data-tour-anchor="friends" onClick={() => go("profile")}>
            Set sharing preferences
            <ArrowRight size={16} />
          </button>
        </section>
      ) : (
        <>
          <div className="dashboard-grid">
            {(["create", "join"] as const).map((action) => (
              <form
                className="panel feature form"
                key={action}
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (
                    await cmd("group", {
                      action,
                      value: action === "create" ? create : join,
                    })
                  ) {
                    setCreate("");
                    setJoin("");
                    if (action === "join") forgetInvitation();
                    notify(
                      action === "create"
                        ? "Private league created"
                        : "League joined",
                    );
                  }
                }}
              >
                <h2>
                  {action === "create"
                    ? "Create a private league"
                    : "Join with an invitation"}
                </h2>
                <label>
                  {action === "create" ? "League name" : "Invitation code"}
                  <input
                    required
                    maxLength={60}
                    value={action === "create" ? create : join}
                    onChange={(e) =>
                      (action === "create" ? setCreate : setJoin)(
                        e.target.value,
                      )
                    }
                  />
                </label>
                <button className="secondary">
                  <Plus size={15} />
                  {action === "create" ? "Create league" : "Join league"}
                </button>
                {action === "join" && join && <button type="button" className="secondary" onClick={async () => {
                  if (await cmd("group", { action: "bookmark", value: join }))
                    notify(saveInvitation(join) ? "Invitation saved on this device" : "Keep the original link. This browser blocked storage.");
                }}>Save invitation for later</button>}
              </form>
            ))}
          </div>
          {s.groups.map((g) => (
            <section className="panel feature" key={g.id}>
              <div className="cardhead">
                <Users size={18} />
                <h2>{g.name}</h2>
              </div>
              {g.mine && <div className="lesson-adapt">
                {g.invite && <>
                  <ShareLink label="Share private invitation" url={new URL("/friends#invite=" + g.invite, location.origin).href} />
                  <small>Expires {g.expires.slice(0, 10)}</small>
                  <button className="secondary" onClick={() => cmd("group", { action: "revoke", value: g.id })}>Revoke link</button>
                </>}
                <button className="secondary" onClick={() => cmd("group", { action: "renew", value: g.id })}>
                  {g.invite ? "Replace link" : "Create invitation link"}
                </button>
              </div>}
              <h3>Weekly learning leaderboard</h3>
              {g.members.map((m, i) => (
                <div key={m.id} className="quickrow">
                  <b>{i + 1}</b>
                  <span className="grow">{m.name}</span>
                  <Chip>{m.points} learning points</Chip>
                  {m.badges !== null && <Chip>{m.badges} world badges</Chip>}
                  {!m.mine && <button type="button" onClick={() => setBlocking({ group: g.id, member: m.id })}>Block</button>}
                  {g.mine && m.id !== g.creatorId && (
                    <button
                      onClick={() =>
                        cmd("removeMember", { group: g.id, member: m.id })
                      }
                    >
                      Remove
                    </button>
                  )}
                </div>
              ))}
              <GroupChallenge g={g} />
              <button className="secondary" onClick={() => setLeaving(g.id)}>
                {g.mine ? "Close league" : "Leave league"}
              </button>
            </section>
          ))}
        </>
      )}
      {blocking && <Dialog title="Block this league member" close={() => setBlocking(null)}>
        <p>Blocking separates your accounts in shared leagues and prevents either account joining a league the other belongs to.</p>
        <button className="secondary" onClick={async () => {
          if (await cmd("blockMember", blocking)) setBlocking(null);
        }}>Confirm block</button>
      </Dialog>}
      {leaving && (
        <Dialog title="Confirm league change" close={() => setLeaving("")}>
          <p>
            Leave this group or close it for all members if you are the owner.
          </p>
          <button
            className="secondary"
            onClick={async () => {
              if (await cmd("group", { action: "leave", value: leaving }))
                setLeaving("");
            }}
          >
            Confirm
          </button>
        </Dialog>
      )}
    </>
  );
}
