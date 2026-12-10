/** Unit tests for which Market tab an offer is listed on (run after `nest build`). */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { marketSectionOf } from "../../dist/offers/market-section.js";

const offer = (posterRole: string, stockLotId: string | null = null, listedFromStock = false) => ({ posterRole, stockLotId, listedFromStock });

describe("market section", () => {
  it("buyers' and sellers' posts are always stock", () => {
    assert.equal(marketSectionOf(offer("BUYER")), "STOCK");
    assert.equal(marketSectionOf(offer("SELLER")), "STOCK");
  });

  it("a supplier's own produce (a crop, or posted from My produce) is produced", () => {
    assert.equal(marketSectionOf(offer("SUPPLIER")), "PRODUCED");
  });

  it("a supplier's post backed by a stock lot (incl. a harvested crop's post) is stock", () => {
    assert.equal(marketSectionOf(offer("SUPPLIER", "lot-1")), "STOCK");
  });

  it("a supplier listing stock they bought on the market is stock", () => {
    assert.equal(marketSectionOf(offer("SUPPLIER", null, true)), "STOCK");
  });
});
