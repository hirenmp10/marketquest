import { beforeAll, expect, it } from "vitest";
import { mkdtempSync, statSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { dayIST, worlds } from "../lib/curriculum";
import { transaction } from "../lib/db";
import { identify } from "../lib/identity";
import {
  adventures,
  adventureTransition,
  compoundVisual,
  recommendedAdventure,
} from "../lib/adventures";
import {
  blockMember,
  groupAction,
  leagues,
  leaveMembership,
} from "../lib/social";

beforeAll(() => {
  process.env.APP_MODE = "local";
  process.env.MQ_DATA_DIR = mkdtempSync(join(tmpdir(), "mq-v13-local-"));
});
it("ships an original compact illustration and a scenario recommendation for every world", () => {
  for (const world of worlds) {
    expect(
      statSync(
        "public/art/worlds/" + String(world.id).padStart(2, "0") + ".svg",
      ).size,
    ).toBeLessThan(3000);
    expect(recommendedAdventure(world.id).worlds).toContain(world.id);
  }
  expect(recommendedAdventure(11, 4).id).toBe("borrowing");
});
it("keeps fictional amounts deterministic and compares interest on one principal", () => {
  expect(compoundVisual(10000, 10, 2)).toEqual([
    { year: 0, simple: 10000, compound: 10000 },
    { year: 1, simple: 11000, compound: 11000 },
    { year: 2, simple: 12000, compound: 12100 },
  ]);
  for (const adventure of adventures) {
    for (const decision of adventure.decisions) {
      const step = decision(adventure.initial, true);
      expect(step.choices.filter((choice) => choice.sound)).toHaveLength(1);
      for (const choice of step.choices)
        expect(
          Number.isSafeInteger(adventureTransition(adventure.initial, choice)),
        ).toBe(true);
    }
  }
  const loan = recommendedAdventure(4);
  expect(
    loan.decisions[0](0, true).choices.map((choice) => choice.effect),
  ).toEqual([1800, 1980]);
});
it("checks eligibility, revocation, duplicate joins, blocks and consent withdrawal", async () => {
  const [owner, friend, other] = await transaction(async (tx) => {
    const ids = await Promise.all(
      [1, 2, 3].map(async () => (await identify(tx, null, undefined, true)).id),
    );
    for (const id of ids.slice(0, 2))
      await tx.run("UPDATE profiles SET adult=1,share=1 WHERE id=?", [id]);
    return ids;
  });
  const group = (id: string, action: string, value: string) =>
    transaction((tx) => groupAction(tx, id, action, value));
  await group(owner, "create", "Finance explorers");
  const [created] = await transaction((tx) => leagues(tx, owner));
  await expect(group(other, "join", created.invite!)).rejects.toMatchObject({
    status: 403,
  });
  await group(owner, "revoke", created.id);
  await expect(group(friend, "join", created.invite!)).rejects.toThrow(
    "invalid or expired",
  );
  await group(owner, "renew", created.id);
  const [renewed] = await transaction((tx) => leagues(tx, owner));
  await group(friend, "bookmark", renewed.invite!);
  expect(await transaction((tx) => leagues(tx, friend))).toHaveLength(0);
  await group(friend, "join", renewed.invite!);
  await group(friend, "join", renewed.invite!);
  const [joined] = await transaction((tx) => leagues(tx, friend));
  expect(joined.invite).toBeNull();
  expect(joined.members).toHaveLength(2);
  expect(joined.members.every((person) => person.points === 0)).toBe(true);
  await transaction(async (tx) => {
    await tx.run("INSERT INTO xp VALUES(?,?,?,?)", [
      friend,
      "simulated-looking-score",
      9000,
      dayIST(),
    ]);
    await tx.run("INSERT INTO activities VALUES(?,?,?)", [
      friend,
      dayIST(),
      "application/1-1",
    ]);
  });
  const [scored] = await transaction((tx) => leagues(tx, owner));
  expect(scored.members.find((person) => person.id === friend)?.points).toBe(1);
  await transaction((tx) => blockMember(tx, owner, created.id, friend));
  expect(await transaction((tx) => leagues(tx, friend))).toHaveLength(0);
  await expect(group(friend, "join", renewed.invite!)).rejects.toMatchObject({
    status: 403,
  });
  await group(owner, "leave", created.id);
  await transaction(async (tx) => {
    await leaveMembership(tx, owner);
    await tx.run("UPDATE profiles SET share=0 WHERE id=?", [owner]);
  });
  await expect(group(owner, "create", "New group")).rejects.toMatchObject({
    status: 403,
  });
});
