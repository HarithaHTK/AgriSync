/** Unit tests for batch release order (run after `nest build`: `pnpm --filter @agrisync/backend test`). */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { Prisma } from "../../dist/generated/prisma/client.js";
import { planAllocation } from "../../dist/stock/stock-allocation.js";

const D = (n: number) => new Prisma.Decimal(n);
const lot = (id: string, remaining: number, bestBefore: string | null, stockedAt = "2026-12-01") => ({
  id,
  remaining: D(remaining),
  bestBefore: bestBefore ? new Date(`${bestBefore}T00:00:00Z`) : null,
  stockedAt: new Date(`${stockedAt}T00:00:00Z`),
});

describe("planAllocation (FEFO, then FIFO)", () => {
  it("releases the lot that expires first, even when it is the bigger batch", () => {
    const p = planAllocation([lot("small-long", 30, "2026-12-20"), lot("big-short", 80, "2026-12-08")], D(20), "2026-12-06");
    assert.deepEqual(p.lines.map((l) => [l.lot.id, l.take.toNumber()]), [["big-short", 20]]);
  });

  it("spills into the next-expiring lot when the first runs out", () => {
    const p = planAllocation([lot("b", 10, "2026-12-10"), lot("a", 5, "2026-12-07")], D(12), "2026-12-06");
    assert.deepEqual(p.lines.map((l) => [l.lot.id, l.take.toNumber()]), [["a", 5], ["b", 7]]);
    assert.equal(p.shortfall.toNumber(), 0);
  });

  it("breaks best-before ties first-in-first-out", () => {
    const p = planAllocation([lot("newer", 10, "2026-12-10", "2026-12-04"), lot("older", 10, "2026-12-10", "2026-12-01")], D(5), "2026-12-06");
    assert.equal(p.lines[0].lot.id, "older");
  });

  it("never releases expired, uninspected or empty lots, and reports the shortfall", () => {
    const p = planAllocation(
      [lot("expired", 50, "2026-12-05"), lot("uninspected", 50, null), lot("empty", 0, "2026-12-30"), lot("ok", 4, "2026-12-09")],
      D(10),
      "2026-12-06",
    );
    assert.deepEqual(p.lines.map((l) => l.lot.id), ["ok"]);
    assert.equal(p.covered.toNumber(), 4);
    assert.equal(p.shortfall.toNumber(), 6);
    assert.deepEqual(p.expired.map((l) => l.id), ["expired"]);
    assert.deepEqual(p.awaitingInspection.map((l) => l.id), ["uninspected"]);
  });

  it("checks best-before against the day the stock is needed, not today", () => {
    const p = planAllocation([lot("a", 10, "2026-12-08")], D(5), "2026-12-09");
    assert.equal(p.covered.toNumber(), 0);
  });
});
