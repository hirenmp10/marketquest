"use client";
import { useState } from "react";
import { Shield, ArrowRight, Users, Plus } from "lucide-react";
import { useGame, PageHead, Dialog, Chip } from "./shared";
import GroupChallenge from "./GroupChallenge";
export default function Friends() {
  const { s, cmd, notify, go } = useGame(),
    [create, setCreate] = useState(""),
    [join, setJoin] = useState(""),
    [leaving, setLeaving] = useState("");
  return (
    <>
      <PageHead
        eyebrow="LEARNING COMMUNITY"
        title="Friends league"
        sub="Practise together in private groups and celebrate learning progress."
      />
      {!s.profile.share ? (
        <section className="panel feature">
          <Shield />
          <h2>Choose what you share</h2>
          <p>
            Private leagues are available to verified adults who opt in.
            Members see your nickname and learning XP.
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
              </form>
            ))}
          </div>
          {s.groups.map((g) => (
            <section className="panel feature" key={g.id}>
              <div className="cardhead">
                <Users size={18} />
                <h2>{g.name}</h2>
              </div>
              {g.invite && (
                <p>
                  Invitation <code>{g.invite}</code> · expires{" "}
                  {g.expires.slice(0, 10)}{" "}
                  <button
                    className="textlink"
                    onClick={() =>
                      cmd("group", { action: "renew", value: g.id })
                    }
                  >
                    Renew
                  </button>
                </p>
              )}
              <h3>Weekly learning leaderboard</h3>
              {g.members.map((m, i) => (
                <div key={m.id} className="quickrow">
                  <b>{i + 1}</b>
                  <span className="grow">{m.name}</span>
                  <Chip>{m.xp} XP</Chip>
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
