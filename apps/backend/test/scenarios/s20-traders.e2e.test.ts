/**
 * S20 – Traders: find AgriSync users and add them, add people who aren't on AgriSync as placeholders (one per email,
 * shared by everyone who adds them), and link those placeholders when the person signs up. Uses freshly registered
 * accounts, so it doesn't depend on (or change) the demo users.
 */
import assert from "node:assert/strict";
import { before, describe, it } from "node:test";
import { day, product, Session, uniq, uniqEmail } from "../support/api.ts";

const PW = "Traders@12345";
let buyerA: Session, buyerB: Session, seller: Session;

async function register(prefix: string, accountType: string, email = uniqEmail(prefix)): Promise<Session> {
  const s = new Session(email);
  await s.post("/auth/register", { firstName: "Pat", lastName: prefix, email, password: PW, confirmPassword: PW, accountType });
  return s;
}

before(async () => {
  [buyerA, buyerB, seller] = await Promise.all([register("buyera", "BUYER"), register("buyerb", "BUYER"), register("seller", "SELLER")]);
});

describe("S20 traders", () => {
  it("S20.1 search finds AgriSync users, and link adds them once", async () => {
    const { user: me } = await seller.get("/auth/me");
    const found = await buyerA.get(`/traders/search?q=${encodeURIComponent(seller.email)}`);
    const hit = found.find((m: any) => m.kind === "USER" && m.email === seller.email);
    assert.ok(hit, "the seller is found by email");
    assert.equal(hit.role, "SELLER");
    assert.equal((await buyerA.raw("GET", "/traders/search?q=a")).status, 400, "1 character is too short");

    const t = hit.traderId ? { id: hit.traderId } : await buyerA.post("/traders/link", { userId: me.id });
    const again = await buyerA.raw("POST", "/traders/link", { userId: me.id });
    assert.equal(again.status, 409, "already in the list");
    const listed = (await buyerA.get("/traders")).find((x: any) => x.id === t.id);
    assert.equal(listed.userId, me.id);
  });

  it("S20.2 a new trader needs an email that's nobody's yet", async () => {
    assert.equal((await buyerA.raw("POST", "/traders", { name: uniq("No email") })).status, 400, "email required");
    assert.equal((await buyerA.raw("POST", "/traders", { name: uniq("Me"), email: buyerA.email })).status, 400, "own email");
    const r = await buyerA.raw("POST", "/traders", { name: uniq("Seller again"), email: seller.email });
    assert.equal(r.status, 409, "an AgriSync user's email");
    assert.equal(r.body.match.kind, "USER");
  });

  it("S20.3 a placeholder is shared: others are asked to add the same one, then it links on sign-up", async () => {
    const email = uniqEmail("farm");
    const name = uniq("Green Farm");
    const a = await buyerA.post("/traders", { name, email, phone: "0771234567" });
    assert.ok(a.placeholderId, "A's trader is a placeholder");
    assert.equal(a.userId, null);

    // B tries the same email: told who has it, can't make a second one, can add that one.
    const { match } = await buyerB.get(`/traders/lookup?email=${encodeURIComponent(email.toUpperCase())}`);
    assert.equal(match.kind, "PLACEHOLDER");
    assert.equal(match.id, a.placeholderId);
    assert.equal(match.traderId, null);
    const dup = await buyerB.raw("POST", "/traders", { name: uniq("Other name"), email });
    assert.equal(dup.status, 409, "a second trader with the email is refused");
    assert.equal(dup.body.match.id, a.placeholderId);
    const b = await buyerB.post("/traders/link", { placeholderId: a.placeholderId });
    assert.equal(b.placeholderId, a.placeholderId, "B links to the same placeholder");
    assert.equal((await buyerB.raw("POST", "/traders/link", { placeholderId: a.placeholderId })).status, 409);
    assert.ok((await buyerB.get(`/traders/search?q=${encodeURIComponent(email)}`)).some((m: any) => m.traderId === b.id));
    assert.equal((await buyerA.raw("PATCH", `/traders/${a.id}`, { email: uniqEmail() })).status, 400, "linked email is fixed");

    // They sign up with that email: both traders now point at the new account, and the placeholder is gone.
    const joined = await register("farm", "SELLER", email);
    const { user: me } = await joined.get("/auth/me");
    for (const [s, id] of [[buyerA, a.id], [buyerB, b.id]] as const) {
      const t = (await s.get("/traders")).find((x: any) => x.id === id);
      assert.equal(t.userId, me.id, "linked to the new account");
      assert.equal(t.placeholderId, null);
      assert.equal(t.role, "SELLER");
    }
    assert.equal((await buyerA.get(`/traders/lookup?email=${encodeURIComponent(email)}`)).match.kind, "USER");
  });

  it("S20.4 a buyer's supply can name one of their traders", async () => {
    const t = await buyerA.post("/traders", { name: uniq("Veg stall"), email: uniqEmail() });
    const p = await product(buyerA, uniq("Leeks"));
    const demand = await buyerA.post("/demands", { productId: p.id, period: "DAILY", date: day(1), quantity: 10, unit: "kg", fulfillment: "AT_ONCE" });
    const sup = await buyerA.post("/supplies", { demandId: demand.id, supplierName: t.name, traderId: t.id, date: day(1), quantity: 10 });
    assert.equal(sup.traderId, t.id);
    const other = await buyerB.post("/traders", { name: uniq("Not yours"), email: uniqEmail() });
    const r = await buyerA.raw("PATCH", `/supplies/${sup.id}`, { traderId: other.id });
    assert.equal(r.status, 400, "another user's trader is refused");
    assert.equal((await buyerA.raw("GET", "/suppliers")).status, 404, "the old suppliers list is gone");
  });

  it("S20.5 admins see placeholders (and on the dashboard), invite them, and the invite links their traders", async (t) => {
    const admin = new Session(process.env.ADMIN_EMAIL ?? "admin@agrisync.com");
    const signIn = await admin.raw("POST", "/auth/login", { email: admin.email, password: process.env.ADMIN_PASSWORD ?? "Password@123" });
    if (!signIn.ok) return t.skip("admin credentials changed locally");

    const email = uniqEmail("invitee");
    const a = await buyerA.post("/traders", { name: uniq("Hill Farm"), email });
    await buyerB.post("/traders/link", { placeholderId: a.placeholderId });
    assert.equal((await buyerA.raw("GET", "/admin/placeholders")).status, 403, "admins only");

    let row = (await admin.get("/admin/placeholders")).find((p: any) => p.email === email);
    assert.ok(row, "listed");
    assert.equal(row.traderCount, 2);
    assert.equal(row.addedBy.email, buyerA.email);
    assert.equal(row.invite, null);
    const dash = await admin.get("/admin/dashboard");
    assert.ok(dash.users.placeholders.total >= 1);

    const { token } = await admin.post("/admin/invites", { email, firstName: "Hill", lastName: "Farm", role: "SUPPLIER" });
    row = (await admin.get("/admin/placeholders")).find((p: any) => p.email === email);
    assert.equal(row.invite.role, "SUPPLIER", "the pending invite shows");

    const joined = new Session(email);
    await joined.post(`/auth/invites/${token}/accept`, { firstName: "Hill", lastName: "Farm", password: PW, confirmPassword: PW });
    assert.equal((await admin.get("/admin/placeholders")).find((p: any) => p.email === email), undefined, "gone once they join");
    const t2 = (await buyerA.get("/traders")).find((x: any) => x.id === a.id);
    assert.equal(t2.role, "SUPPLIER", "linked to the invited account");
  });

  it("S20.6 admins edit and delete placeholders; deleting keeps users' traders as private records", async (t) => {
    const admin = new Session(process.env.ADMIN_EMAIL ?? "admin@agrisync.com");
    const signIn = await admin.raw("POST", "/auth/login", { email: admin.email, password: process.env.ADMIN_PASSWORD ?? "Password@123" });
    if (!signIn.ok) return t.skip("admin credentials changed locally");

    const a = await buyerA.post("/traders", { name: uniq("Typo Farm"), email: uniqEmail("typo") });
    const other = await buyerB.post("/traders", { name: uniq("Other Farm"), email: uniqEmail("other") });
    const id = a.placeholderId;

    const fixed = uniqEmail("fixed");
    const row = await admin.patch(`/admin/placeholders/${id}`, { name: "Fixed Farm", email: fixed.toUpperCase(), location: "Kandy" });
    assert.equal(row.name, "Fixed Farm");
    assert.equal(row.email, fixed, "lower-cased");
    assert.equal((await buyerA.get("/traders")).find((x: any) => x.id === a.id).email, fixed, "the linked trader gets the new email");
    assert.equal((await admin.raw("PATCH", `/admin/placeholders/${id}`, { email: other.email })).status, 409, "another placeholder's email");
    assert.equal((await admin.raw("PATCH", `/admin/placeholders/${id}`, { email: buyerB.email })).status, 409, "an account's email");
    assert.equal((await buyerA.raw("PATCH", `/admin/placeholders/${id}`, { name: "x" })).status, 403, "admins only");

    assert.equal((await admin.raw("DELETE", `/admin/placeholders/${id}`)).status, 204);
    assert.equal((await admin.raw("DELETE", `/admin/placeholders/${id}`)).status, 404);
    const kept = (await buyerA.get("/traders")).find((x: any) => x.id === a.id);
    assert.ok(kept, "the user's trader stays");
    assert.equal(kept.placeholderId, null, "no longer linked");
  });

  it("S20.7 admins delete several placeholders at once", async (t) => {
    const admin = new Session(process.env.ADMIN_EMAIL ?? "admin@agrisync.com");
    const signIn = await admin.raw("POST", "/auth/login", { email: admin.email, password: process.env.ADMIN_PASSWORD ?? "Password@123" });
    if (!signIn.ok) return t.skip("admin credentials changed locally");
    const [x, y] = await Promise.all([
      buyerA.post("/traders", { name: uniq("Bulk One"), email: uniqEmail("bulk") }),
      buyerA.post("/traders", { name: uniq("Bulk Two"), email: uniqEmail("bulk") }),
    ]);
    const gone = "00000000-0000-4000-8000-000000000000";
    const r = await admin.post("/admin/placeholders/bulk/delete", { ids: [x.placeholderId, y.placeholderId, gone] });
    assert.deepEqual(r.done.sort(), [x.placeholderId, y.placeholderId].sort());
    assert.equal(r.failed[0].id, gone, "a missing one is reported, not an error");
    const left = await admin.get("/admin/placeholders");
    assert.ok(!left.some((p: any) => p.id === x.placeholderId || p.id === y.placeholderId));
    assert.ok((await buyerA.get("/traders")).some((t2: any) => t2.id === x.id && t2.placeholderId === null), "the trader stays");
  });
});
