/**
 * Guest bartender tip handles (Cash App / Venmo / PayPal / Apple Cash) publish through
 * guest-safe /api/house settings and Tip Jar wiring — no parallel tip system.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

process.env.SMOKEY_TEST_NO_LISTEN = "1";

const { app, createTestAdminToken } = await import("./server.js");
const { getSetting, setSetting } = await import("./db.js");

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const read = (rel: string) => readFileSync(join(root, rel), "utf8");
const tipJarSrc = read("client/src/TipJarPage.tsx");
const appSrc = read("client/src/App.tsx");

const TIP_KEYS = [
  "guest_bartender_enabled",
  "guest_bartender_name",
  "guest_bartender_cashapp",
  "guest_bartender_venmo",
  "guest_bartender_paypal",
  "guest_bartender_applecash"
] as const;

function snapshotTips() {
  return Object.fromEntries(TIP_KEYS.map((key) => [key, getSetting(key)]));
}

function restoreTips(previous: Record<string, string | undefined>) {
  for (const key of TIP_KEYS) {
    const value = previous[key];
    if (value === undefined) setSetting(key, key === "guest_bartender_enabled" ? "0" : "");
    else setSetting(key, value);
  }
}

test("PUT guest bartender Cash App publishes on /api/house; disable keeps handle", async () => {
  const token = createTestAdminToken();
  const previous = snapshotTips();
  try {
    const save = await app.inject({
      method: "PUT",
      url: "/api/settings",
      headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
      payload: {
        guest_bartender_enabled: "1",
        guest_bartender_name: "Alex",
        guest_bartender_cashapp: "$alexTips"
      }
    });
    assert.equal(save.statusCode, 200);
    assert.equal(getSetting("guest_bartender_enabled"), "1");
    assert.equal(getSetting("guest_bartender_cashapp"), "$alexTips");

    const house = await app.inject({ method: "GET", url: "/api/house" });
    assert.equal(house.statusCode, 200);
    const body = house.json() as Record<string, string>;
    assert.equal(body.guest_bartender_enabled, "1");
    assert.equal(body.guest_bartender_cashapp, "$alexTips");
    assert.equal(body.guest_bartender_name, "Alex");
    // Guests never see Keeper Discord webhook via the public house payload.
    assert.equal("discord_webhook_url" in body, false);

    const disable = await app.inject({
      method: "PUT",
      url: "/api/settings",
      headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
      payload: { guest_bartender_enabled: "0" }
    });
    assert.equal(disable.statusCode, 200);
    assert.equal(getSetting("guest_bartender_enabled"), "0");
    assert.equal(getSetting("guest_bartender_cashapp"), "$alexTips");

    const houseOff = await app.inject({ method: "GET", url: "/api/house" });
    const off = houseOff.json() as Record<string, string>;
    assert.equal(off.guest_bartender_enabled, "0");
    assert.equal(off.guest_bartender_cashapp, "$alexTips");
  } finally {
    restoreTips(previous);
  }
});

test("guests cannot write guest bartender tip settings", async () => {
  const denied = await app.inject({
    method: "PUT",
    url: "/api/settings",
    headers: { "content-type": "application/json" },
    payload: { guest_bartender_enabled: "1", guest_bartender_cashapp: "$hack" }
  });
  assert.equal(denied.statusCode, 401);
});

test("Tip Jar and Keeper Settings wire guest bartender tips through shared helpers", () => {
  assert.match(tipJarSrc, /guestBartenderEnabled/);
  assert.match(tipJarSrc, /guestBartenderHandles/);
  assert.match(tipJarSrc, /guestBartenderTipsVisible/);
  assert.match(tipJarSrc, /bartender-card/);
  assert.match(tipJarSrc, /QrTipCard/);

  assert.match(appSrc, /guest_bartender_cashapp/);
  assert.match(appSrc, /Show the guest bartender card/);
  // Keeper tip saves must refresh house.settings so Tips updates without a reload.
  assert.match(appSrc, /onHouseChange\(\{\s*settings:\s*partial\s*\}\)/);
});
