import "dotenv/config";
import test from "node:test";
import assert from "node:assert/strict";
import { randomInt } from "node:crypto";
import { setTimeout as pause } from "node:timers/promises";

const emulator = "http://127.0.0.1:9099/";
const base = process.env.TEST_API_URL || "http://localhost:4000/v1";
const mobile = "+919" + randomInt(100000000, 999999999);
const password = "TemporaryTestOnly!12";
async function post(path: string, data: unknown) {
  const result = await fetch(
    emulator +
      "identitytoolkit.googleapis.com/v1/accounts:" +
      path +
      "?key=demo-local-key",
    {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(data),
    },
  );
  assert.equal(result.status, 200, path);
  return result.json();
}
async function phoneLogin() {
  const { sessionInfo } = await post("sendVerificationCode", {
    phoneNumber: mobile,
    recaptchaToken: "test",
  });
  const response = await fetch(
    emulator + "emulator/v1/projects/demo-sevak/verificationCodes",
  );
  const codes = await response.json();
  const sent = codes.verificationCodes.find(
    (v: any) => v.sessionInfo === sessionInfo && v.phoneNumber === mobile,
  );
  assert(sent);
  const { idToken } = await post("signInWithPhoneNumber", {
    sessionInfo,
    code: sent.code,
  });
  assert(idToken);
  return idToken;
}
async function request(
  path: string,
  token: string,
  data?: unknown,
  method = data ? "POST" : "GET",
  expected = method === "POST" ? 201 : 200,
) {
  const r = await fetch(base + "/" + path, {
    method,
    headers: {
      "content-type": "application/json",
      ...(token ? { authorization: "Bearer " + token } : {}),
    },
    body: data ? JSON.stringify(data) : undefined,
  });
  assert.equal(r.status, expected, path);
  return r.json();
}

test("phone onboarding, shop drafts, authorization, OTP-only reset and revoked sessions", async () => {
  assert.equal(process.env.FIREBASE_PROJECT_ID, "demo-sevak");
  assert.equal(process.env.SEVAK_DEMO_MODE, "true");
  assert(["localhost", "127.0.0.1"].includes(new URL(base).hostname));
  const first = await phoneLogin();
  await request("identity/profile", first, undefined, "GET", 404);
  const profile = await request("identity/register", first, {
    name: "Demo test account",
    language: "hi",
    village: "Najibabad",
    password,
  });
  assert.equal(profile.phone, mobile);
  await request("identity/reset", first, { password }, "POST", 409);
  const { token } = await request("identity/login", "", {
    phone: mobile,
    password,
  });
  const session = await post("signInWithCustomToken", {
    token,
    returnSecureToken: true,
  });
  assert.equal(
    (await request("identity/profile", session.idToken)).phone,
    mobile,
  );
  await request("identity/reset", session.idToken, { password }, "POST", 403);
  const shop = {
    name: "Test counter",
    category: "hardware",
    description: "Test registration",
    address: "Demo address",
    landmark: "Demo landmark",
    hub: "Najibabad",
    point: [78.3, 29.6],
    phone: mobile,
    hours: "09:00–18:00",
    publishContact: false,
    draft: true,
  };
  const draft = await request("bazaar/shops", first, shop);
  assert.equal(draft.status, "DRAFT");
  await request("bazaar/shops/" + draft.id, "", undefined, "GET", 404);
  const submitted = await request(
    "bazaar/shops/" + draft.id,
    first,
    { ...shop, name: "Updated test counter", draft: false },
    "PATCH",
  );
  assert.equal(submitted.status, "SUBMITTED");
  assert.equal(submitted.name, "Updated test counter");
  await request("bazaar/shops/" + draft.id, first, shop, "PATCH");
  await pause(1100);
  const fresh = await phoneLogin();
  const next = password + "B";
  await request("identity/reset", fresh, { password: next });
  await request("identity/profile", session.idToken, undefined, "GET", 401);
  await request("identity/login", "", { phone: mobile, password }, "POST", 401);
  const result = await request("identity/login", "", {
    phone: mobile,
    password: next,
  });
  assert(result.token);
});
