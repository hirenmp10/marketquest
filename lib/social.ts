import { dayIST } from "./curriculum";
import { challenge } from "./challenges";
import { randomBytes, randomUUID } from "node:crypto";
import { DomainError, type Tx } from "./db";
export async function leagues(tx: Tx, owner: string) {
  const rows = await tx.rows<{
    id: string;
    name: string;
    creator: string;
    invite: string;
    expires: string;
  }>(
    "SELECT g.* FROM leagues g JOIN members m ON m.league=g.id WHERE m.owner=? AND g.id NOT IN (SELECT league FROM suspended_leagues)",
    [owner],
  );
  return Promise.all(
    rows.map(async (g) => ({
      id: g.id,
      creatorId: g.creator,
      name: g.name,
      mine: g.creator === owner,
      invite: g.creator === owner ? g.invite : null,
      expires: g.expires,
      challenge: await challenge(tx, g.id, owner),
      members: await tx.rows<{ id: string; name: string; xp: number }>(
        "SELECT p.id,p.name,COALESCE(SUM(x.amount),0) AS xp FROM members m JOIN profiles p ON p.id=m.owner LEFT JOIN xp x ON x.owner=p.id AND x.created>=? WHERE m.league=? AND p.share=1 GROUP BY p.id,p.name ORDER BY xp DESC,p.name",
        [dayIST(new Date(Date.now() - 6 * 86400000)), g.id],
      ),
    })),
  );
}
export async function leaveMembership(tx: Tx, owner: string, league?: string) {
  const where = league ? "owner=? AND league=?" : "owner=?";
  const args = league ? [owner, league] : [owner];
  for (const table of ["group_quizzes", "group_budgets", "members"])
    await tx.run("DELETE FROM " + table + " WHERE " + where, args);
}
export async function groupAction(
  tx: Tx,
  owner: string,
  action: string,
  value: string,
) {
  const [p] = await tx.rows<{ adult: number; share: number }>(
    "SELECT adult,share FROM profiles WHERE id=?",
    [owner],
  );
  if (!p.adult || !p.share)
    throw new DomainError(
      "Confirm adult eligibility and opt into learning leagues in Profile.",
      403,
    );
  if (action === "leave") {
    await tx.run("DELETE FROM leagues WHERE id=? AND creator=?", [
      value,
      owner,
    ]);
    await leaveMembership(tx, owner, value);
    return;
  }
  if (action === "renew") {
    await tx.run(
      "UPDATE leagues SET invite=?,expires=? WHERE id=? AND creator=?",
      [
        randomBytes(10).toString("hex"),
        new Date(Date.now() + 7 * 86400000).toISOString(),
        value,
        owner,
      ],
    );
    return;
  }
  const [enrolment] = await tx.rows<{ value: string }>(
    "SELECT value FROM settings WHERE key='league_enrolment'",
  );
  if (enrolment?.value === "paused")
    throw new DomainError("New league memberships are paused", 409);
  const count = await tx.rows("SELECT league FROM members WHERE owner=?", [
    owner,
  ]);
  if (count.length >= 8)
    throw new DomainError("Eight leagues per learner are supported");
  let id: string = randomUUID();
  if (action === "create") {
    await tx.run("INSERT INTO leagues VALUES(?,?,?,?,?)", [
      id,
      value,
      owner,
      randomBytes(10).toString("hex"),
      new Date(Date.now() + 7 * 86400000).toISOString(),
    ]);
  } else {
    const [g] = await tx.rows<{ id: string }>(
      "SELECT id FROM leagues WHERE invite=? AND expires>? AND id NOT IN (SELECT league FROM suspended_leagues)",
      [value, new Date().toISOString()],
    );
    if (!g) throw new DomainError("Invitation is invalid or expired");
    const [excluded] = await tx.rows(
      "SELECT owner FROM league_exclusions WHERE league=? AND owner=?",
      [g.id, owner],
    );
    if (excluded) throw new DomainError("Membership unavailable", 403);
    id = g.id;
  }
  await tx.run("INSERT INTO members VALUES(?,?) ON CONFLICT DO NOTHING", [
    id,
    owner,
  ]);
}
