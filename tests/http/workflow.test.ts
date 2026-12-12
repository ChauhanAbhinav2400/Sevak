import "dotenv/config";
import test from "node:test";
import assert from "node:assert/strict";
import sharp from "sharp";
import fixture from "../../infrastructure/demo/market-road.json";
const base = process.env.TEST_API_URL || "http://localhost:4000/v1";
const tokens: Record<string, string> = {};
async function request(
  role: string,
  path: string,
  method = "GET",
  body?: unknown,
  status = 200,
) {
  const response = await fetch(base + "/" + path, {
    method,
    headers: {
      "content-type": "application/json",
      ...(tokens[role] ? { authorization: "Bearer " + tokens[role] } : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = await response.json();
  assert.equal(
    response.status,
    status,
    path + " " + String(data.message || "unexpected status"),
  );
  return data;
}
async function waitFor(fn: () => Promise<any>, predicate: (x: any) => boolean) {
  const deadline = Date.now() + 30000;
  while (Date.now() < deadline) {
    const v = await fn();
    if (predicate(v)) return v;
    await new Promise((r) => setTimeout(r, 500));
  }
  throw Error("Timed out waiting for domain event");
}
test("complete quotation, assignment and code workflow through the public gateway", async () => {
  assert.equal(
    process.env.FIREBASE_PROJECT_ID,
    "demo-sevak",
    "Run against the isolated demo environment",
  );
  for (const [role, phone] of [
    ["buyer", "+919000000101"],
    ["seller", "+919000000102"],
    ["driver", "+919000000103"],
    ["admin", "+919000000104"],
  ]) {
    const { token } = await request(
      "",
      "identity/login",
      "POST",
      { phone, password: "SevakDemo2026!" },
      201,
    );
    const response = await fetch(
      "http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signInWithCustomToken?key=demo-local-key",
      {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ token, returnSecureToken: true }),
      },
    );
    const auth = await response.json();
    assert(auth.idToken, JSON.stringify(auth));
    tokens[role] = auth.idToken;
  }
  await request("", "order/orders", "GET", undefined, 401);
  await request("buyer", "trust-safety/admin", "GET", undefined, 403);
  await request(
    "buyer",
    "identity/reset",
    "POST",
    { password: "ChangedTestPassword" },
    403,
  );
  const stops = fixture.stops.map(({ name, point }) => ({ name, point }));
  const road = await request(
    "driver",
    "geospatial/routes",
    "POST",
    { stops },
    201,
  );
  const trip = await request(
    "driver",
    "ride/trips",
    "POST",
    {
      vehicleId: "20000000-0000-4000-8000-000000000001",
      routeId: road.id,
      depart: new Date(Date.now() + 3600000),
      seats: 4,
      weight: 40000,
      volume: 100000,
      parcels: 5,
      fare: 2500,
      parcelFee: 3000,
      maxDetour: 1000,
    },
    201,
  );
  const image = await sharp({
    create: { width: 8, height: 8, channels: 3, background: "#165332" },
  })
    .png()
    .toBuffer();
  const grant = await request(
    "buyer",
    "trust-safety/uploads",
    "POST",
    { purpose: "item", mime: "image/png", size: image.length },
    201,
  );
  assert.equal(grant.localDemo, true);
  const photo = "trust-safety/uploads/" + grant.id;
  await request(
    "buyer",
    photo + "/finish",
    "POST",
    { image: image.toString("base64") },
    201,
  );
  await request("driver", photo, "GET", undefined, 403);
  await request("", photo, "GET", undefined, 403);
  await request("seller", photo, "GET", undefined, 403);
  const productGrant = await request(
    "seller",
    "trust-safety/uploads",
    "POST",
    { purpose: "shop", mime: "image/png", size: image.length },
    201,
  );
  await request(
    "seller",
    "trust-safety/uploads/" + productGrant.id + "/finish",
    "POST",
    { image: image.toString("base64") },
    201,
  );
  const shopId = "10000000-0000-4000-8000-000000000001";
  const product = await request(
    "seller",
    "bazaar/shops/" + shopId + "/products",
    "POST",
    {
      name: "Workflow soap",
      description: "Photo checked through the public shop listing",
      pricePaise: 2500,
      unit: "piece",
      imageId: productGrant.id,
    },
    201,
  );
  assert.equal(product.imageId, productGrant.id);
  await request(
    "buyer",
    "bazaar/shops/" + shopId + "/products",
    "POST",
    {
      name: "Unauthorized soap",
      description: "A buyer cannot edit the seller's catalogue",
      pricePaise: 2500,
      unit: "piece",
      imageId: productGrant.id,
    },
    404,
  );
  await request("seller", "bazaar/products/" + product.id, "PATCH", {
    active: false,
  });
  assert.equal(
    (await request("buyer", "bazaar/shops/" + shopId + "/products")).some(
      (row: any) => row.id === product.id,
    ),
    false,
  );
  await request(
    "buyer",
    "trust-safety/uploads/" + productGrant.id,
    "GET",
    undefined,
    403,
  );
  await request("seller", "bazaar/products/" + product.id, "PATCH", {
    active: true,
  });
  assert.equal(
    (await request("buyer", "bazaar/shops/" + shopId + "/products")).some(
      (row: any) => row.id === product.id,
    ),
    true,
  );
  assert.match(
    (await request("buyer", "trust-safety/uploads/" + productGrant.id)).url,
    /^data:image\/webp;base64,/,
  );
  assert.match(
    (await request("", "trust-safety/uploads/" + productGrant.id)).url,
    /^data:image\/webp;base64,/,
  );
  await request("seller", "bazaar/products/" + product.id, "PATCH", {
    active: false,
  });
  const order = await request(
    "buyer",
    "order/orders",
    "POST",
    {
      shopId: "10000000-0000-4000-8000-000000000000",
      photoIds: [grant.id],
      items: [{ description: "Workflow fan belt", quantity: 1, unit: "piece" }],
      destination: stops[2],
    },
    201,
  );
  assert.match(
    (await request("seller", photo)).url,
    /^data:image\/webp;base64,/,
  );
  await request("driver", photo, "GET", undefined, 403);
  await request("driver", "order/orders/" + order.id, "GET", undefined, 403);
  await request(
    "buyer",
    "order/orders/" + order.id + "/action",
    "POST",
    { action: "ready" },
    403,
  );
  const quotePath = "order/orders/" + order.id + "/quote";
  await request(
    "seller",
    quotePath,
    "POST",
    {
      lines: [{ description: "Fan belt", quantity: 1, unitPrice: 25000 }],
      prepaid: true,
    },
    201,
  );
  await request(
    "seller",
    quotePath,
    "POST",
    {
      lines: [{ description: "Fan belt", quantity: 1, unitPrice: 27000 }],
      prepaid: true,
    },
    201,
  );
  const action = "order/orders/" + order.id + "/action";
  await request(
    "buyer",
    action,
    "POST",
    { action: "accept", revision: 1 },
    409,
  );
  await request(
    "buyer",
    action,
    "POST",
    { action: "accept", revision: 2 },
    201,
  );
  await request("seller", action, "POST", { action: "prepare" }, 201);
  await request("seller", action, "POST", { action: "ready" }, 409);
  await request("seller", action, "POST", { action: "acknowledge" }, 201);
  await request("seller", action, "POST", { action: "ready" }, 201);
  let parcel = await waitFor(
    () =>
      request("buyer", "delivery/parcels").then((rows) =>
        rows.find((p: any) => p.orderId === order.id),
      ),
    Boolean,
  );
  const path = "delivery/parcels/" + parcel.id;
  await request(
    "buyer",
    path + "/details",
    "POST",
    {
      description: "Fan belt",
      category: "parts",
      weight: 500,
      dimensions: [20, 15, 5],
      ready: new Date(),
      fee: 3000,
      declared: true,
    },
    201,
  );
  const offer = await request(
    "buyer",
    path + "/offers",
    "POST",
    { tripId: trip.id, fee: 3000 },
    201,
  );
  await request("buyer", path + "/select", "POST", { offerId: offer.id }, 201);
  await request("driver", path + "/action", "POST", { action: "accept" }, 201);
  parcel = await waitFor(
    () =>
      request("buyer", "delivery/parcels").then((rows) =>
        rows.find((p: any) => p.id === parcel.id),
      ),
    (p) => p?.state === "ASSIGNED",
  );
  await request("buyer", path + "/code/pickup", "GET", undefined, 403);
  await request(
    "driver",
    path + "/verify/delivery",
    "POST",
    { code: "000000" },
    409,
  );
  await request("admin", path + "/contact", "GET", undefined, 403);
  assert.equal(
    (await request("driver", path + "/contact")).name,
    "Demo Shopkeeper",
  );
  const prev = await request("driver", path + "/code/pickup");
  const pickup = await request(
    "driver",
    path + "/regenerate/pickup",
    "POST",
    {},
    201,
  );
  assert.notEqual(pickup.code, prev.code);
  await request(
    "seller",
    path + "/verify/pickup",
    "POST",
    { code: prev.code },
    400,
  );
  const wrong = pickup.code === "000000" ? "000001" : "000000";
  await request(
    "seller",
    path + "/verify/pickup",
    "POST",
    { code: wrong },
    400,
  );
  await request(
    "seller",
    path + "/verify/pickup",
    "POST",
    { code: pickup.code },
    201,
  );
  await request(
    "seller",
    path + "/verify/pickup",
    "POST",
    { code: pickup.code },
    409,
  );
  await request(
    "driver",
    "ride/trips/" + trip.id + "/action",
    "POST",
    { state: "CANCELLED", progress: 0 },
    409,
  );
  await request(
    "driver",
    path + "/action",
    "POST",
    { action: "withdraw" },
    409,
  );
  await request("buyer", action, "POST", { action: "cancel" }, 409);
  const delivery = await request("buyer", path + "/code/delivery");
  assert.notEqual(delivery.code, pickup.code);
  await request(
    "driver",
    path + "/verify/delivery",
    "POST",
    { code: delivery.code },
    201,
  );
  await waitFor(
    () => request("buyer", "order/orders/" + order.id),
    (o) => o.state === "FULFILLED",
  );
  await request(
    "buyer",
    "trust-safety/reviews",
    "POST",
    { orderId: order.id, stars: 5, comment: "Automated workflow review" },
    201,
  );
  const inbox = await waitFor(
    () => request("buyer", "notification/inbox"),
    (q) =>
      q.items.some(
        (n: any) => n.kind === "parcel.delivered" && n.entity === parcel.id,
      ),
  );
  assert(inbox.unread > 0);
});
