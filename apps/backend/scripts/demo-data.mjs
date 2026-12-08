// Sets up three demo accounts with some work already under way, through the API only.
// How to use it and what to show: apps/mobile/docs/demo-guide.md
//
//   DEMO_PASSWORD=... node apps/backend/scripts/demo-data.mjs <api-address>
//   DEMO_PASSWORD=... node apps/backend/scripts/demo-data.mjs <api-address> --cleanup <tag>

const [address, flag, oldTag] = process.argv.slice(2);
const password = process.env.DEMO_PASSWORD;
const cleaning = flag === "--cleanup";

if (!address || !password || (flag && !(cleaning && oldTag))) {
  console.error("Usage: DEMO_PASSWORD=... node demo-data.mjs <api-address> [--cleanup <tag>]");
  process.exit(1);
}

const api = `${address.replace(/\/+$/, "")}/api`;

const PEOPLE = {
  buyer: { firstName: "Lagoon", lastName: "Hotel", accountType: "BUYER" },
  seller: { firstName: "Nimal", lastName: "Perera", accountType: "SELLER" },
  supplier: { firstName: "Kamala", lastName: "Silva", accountType: "SUPPLIER" },
};

const emailOf = (role, tag) => `${role}.${tag}@example.com`;

// The server counts days in UTC.
const day = (fromToday) => new Date(Date.now() + fromToday * 86_400_000).toISOString().slice(0, 10);

async function call(method, path, token, body) {
  const response = await fetch(api + path, {
    method,
    headers: { "content-type": "application/json", ...(token && { authorization: `Bearer ${token}` }) },
    body: body && JSON.stringify(body),
  });
  const result = await response.json().catch(() => null);
  if (!response.ok) {
    const error = new Error(`${method} ${path}: ${response.status} ${result?.message ?? ""}`);
    error.status = response.status;
    throw error;
  }
  return result;
}

const signIn = async (role, tag) =>
  (await call("POST", "/auth/login", null, { email: emailOf(role, tag), password, client: "MOBILE" })).token;

/** Registers the three accounts under the first free tag for today: 1208, then 1208b, 1208c… */
async function register() {
  const today = day(0).slice(5).replace("-", "");
  for (const suffix of ["", ..."bcdefghij"]) {
    const tag = today + suffix;
    try {
      for (const [role, person] of Object.entries(PEOPLE)) {
        await call("POST", "/auth/register", null, {
          ...person,
          email: emailOf(role, tag),
          password,
          confirmPassword: password,
        });
      }
      return tag;
    } catch (error) {
      if (error.status !== 409) throw error;
    }
  }
  throw new Error(`Every demo account for ${today} is taken.`);
}

async function setUp() {
  const tag = await register();
  const buyer = await signIn("buyer", tag);
  const seller = await signIn("seller", tag);
  const supplier = await signIn("supplier", tag);

  const product = {};
  for (const name of ["Tomato", "Carrot", "Beans"]) {
    product[name] = await call("POST", "/products", buyer, { name, unit: "kg" });
  }

  /** A demand on the market. */
  async function need(name, quantity, inDays) {
    const demand = await call("POST", "/demands", buyer, {
      productId: product[name].id,
      period: "DAILY",
      date: day(inDays),
      quantity,
      unit: "kg",
      fulfillment: "AT_ONCE",
    });
    return call("POST", "/feed", buyer, { demandId: demand.id, visibleTo: ["SELLER"] });
  }

  /** The supplier's crop, harvested today. */
  async function harvest(name, quantity) {
    const crop = await call("POST", "/produce-plans", supplier, {
      product: name,
      unit: "kg",
      expectedQuantity: quantity,
      harvestFrom: day(0),
    });
    await call("POST", `/produce-plans/${crop.id}/status`, supplier, {
      status: "HARVESTED",
      date: day(0),
      harvestedQuantity: quantity,
    });
  }

  /** Puts a quality check on every lot still waiting for one. */
  async function checkLots(token, bestBeforeByProduct) {
    for (const lot of await call("GET", "/stock/lots", token)) {
      const inDays = bestBeforeByProduct[lot.product];
      if (inDays === undefined || lot.bestBefore) continue;
      await call("PATCH", `/stock/lots/${lot.id}/inspection`, token, { quality: "GOOD", bestBefore: day(inDays) });
    }
  }

  /** The seller buys some of what the supplier has on sale, and puts it into stock. */
  async function buyFromSupplier(name, available, quantity, unitPrice) {
    const offer = await call("POST", "/offers", supplier, {
      product: name,
      unit: "kg",
      quantity: available,
      unitPrice,
      availableFrom: day(0),
    });
    await call("PATCH", `/offers/${offer.id}`, supplier, { status: "OPEN", visibleTo: ["SELLER"] });
    const request = await call("POST", "/offer-requests", seller, { offerId: offer.id, quantity, date: day(0) });
    await call("POST", `/offer-requests/${request.id}/accept`, supplier);

    const incoming = await call("GET", "/stock/seller/incoming", seller);
    const delivery = incoming.find((item) => item.product === name);
    if (!delivery) throw new Error(`The seller has no ${name} on its way.`);
    await call("POST", "/stock/seller/receive", seller, { kind: delivery.kind, id: delivery.id, mode: "STOCK" });
  }

  // Stock: the supplier can fill the tomato order, the seller already holds part of it.
  await harvest("Tomato", 150);
  await checkLots(supplier, { Tomato: 6 });
  await buyFromSupplier("Tomato", 40, 40, 160);
  await harvest("Carrot", 80);
  await checkLots(supplier, { Carrot: 8 });
  await buyFromSupplier("Carrot", 20, 20, 120);
  // The carrots are close to their best-before day, which raises a reminder.
  await checkLots(seller, { Tomato: 6, Carrot: 2 });

  // A crop due soon, partly on sale before harvest.
  const beans = await call("POST", "/produce-plans", supplier, {
    product: "Beans",
    unit: "kg",
    expectedQuantity: 60,
    harvestFrom: day(3),
  });
  const preHarvest = await call("POST", "/offers", supplier, {
    product: "Beans",
    unit: "kg",
    quantity: 30,
    unitPrice: 260,
    availableFrom: day(3),
    producePlanId: beans.id,
  });
  await call("PATCH", `/offers/${preHarvest.id}`, supplier, { status: "OPEN", visibleTo: ["SELLER", "BUYER"] });

  // One order already agreed, and one request still waiting for the buyer's answer.
  const carrots = await need("Carrot", 50, 1);
  const agreed = await call("POST", "/supply-requests", seller, {
    postId: carrots.id,
    quantity: 50,
    unitPrice: 190,
    date: day(1),
  });
  await call("POST", `/supply-requests/${agreed.id}/accept`, buyer);

  const beansNeed = await need("Beans", 25, 3);
  await call("POST", "/supply-requests", seller, { postId: beansNeed.id, quantity: 25, unitPrice: 320, date: day(3) });

  console.log(`\nDemo data is ready. Tag: ${tag}\n`);
  for (const role of Object.keys(PEOPLE)) console.log(`  ${role.padEnd(9)}${emailOf(role, tag)}`);
  console.log(`\nThe password is your DEMO_PASSWORD. Afterwards, run with: --cleanup ${tag}\n`);
}

/** Takes one run's posts and offers off the shared market and cancels its open orders. The accounts stay. */
async function cleanUp(tag) {
  const buyer = await signIn("buyer", tag);
  const seller = await signIn("seller", tag);
  const supplier = await signIn("supplier", tag);
  const skipped = [];

  const attempt = (method, path, token, body) =>
    call(method, path, token, body).catch((error) => skipped.push(error.message));

  for (const token of [seller, supplier]) {
    for (const order of await call("GET", "/orders", token)) {
      if (["IN_PROGRESS", "READY"].includes(order.status)) {
        await attempt("PATCH", `/orders/${order.id}`, token, { status: "CANCELLED" });
      }
    }
  }

  for (const token of [buyer, seller, supplier]) {
    for (const offer of await call("GET", "/offers/mine", token)) {
      if (offer.status === "OPEN") await attempt("PATCH", `/offers/${offer.id}`, token, { status: "CLOSED" });
    }
    for (const post of await call("GET", "/feed/mine", token)) {
      await attempt("DELETE", `/feed/${post.id}`, token);
    }
  }

  console.log(`Cleaned up ${tag}.`);
  if (skipped.length) console.log(`Left as it was:\n  ${skipped.join("\n  ")}`);
}

try {
  await (cleaning ? cleanUp(oldTag) : setUp());
} catch (error) {
  console.error(error.message);
  process.exit(1);
}
