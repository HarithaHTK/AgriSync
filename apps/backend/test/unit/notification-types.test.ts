import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { categoryOf, NOTIFICATION_CATEGORIES, NOTIFICATION_TYPES } from "../../dist/notifications/notification-types.js";
import { notify } from "../../dist/notifications/notify.js";

/** Just enough of a database to see what notify() would write. */
function fakeDb(off: Record<string, string[]>) {
  const written: any[] = [];
  const db: any = {
    user: { findMany: async () => Object.entries(off).map(([id, notificationsOff]) => ({ id, notificationsOff })) },
    notification: { createMany: async ({ data }: { data: any[] }) => void written.push(...data) },
  };
  return { db, written };
}

const person = (id: string) => ({ id, firstName: "A", lastName: "B" });

describe("notifications", () => {
  it("every type has a category, and every category a type", () => {
    assert.deepEqual([...new Set(NOTIFICATION_TYPES.map(categoryOf))].sort(), [...NOTIFICATION_CATEGORIES].sort());
  });

  it("leaves out switched-off categories and the person who acted", async () => {
    const { db, written } = fakeDb({ buyer: ["DELIVERY"], seller: [] });
    await notify(
      db,
      { userId: "buyer", type: "DELIVERED", actor: person("seller"), product: "Leeks" },
      { userId: "buyer", type: "REQUEST_ACCEPTED", actor: person("seller"), product: "Leeks", target: "MY_REQUEST", targetId: "r1" },
      { userId: "seller", type: "RECEIVED", actor: person("seller"), product: "Leeks" },
    );
    assert.deepEqual(
      written.map((n) => [n.userId, n.type, n.actorName, n.target, n.targetId]),
      [["buyer", "REQUEST_ACCEPTED", "A B", "MY_REQUEST", "r1"]],
    );
  });

  it("names no target without an id to open", async () => {
    const { db, written } = fakeDb({ buyer: [] });
    await notify(db, { userId: "buyer", type: "RECEIVED", target: "ORDER", targetId: undefined, product: "Leeks" });
    assert.deepEqual([written[0].target, written[0].targetId, written[0].actorName], [null, null, null]);
  });
});
