import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { db, setSetting } from "./db.js";
import {
  mapTaplistIoTap,
  parseTaplistIoVenue,
  syncTapsFromTaplistIo,
  type TaplistIoTap
} from "./taplist_io.js";

process.env.SMOKEY_TEST_NO_LISTEN = "1";
const { app, createTestAdminToken } = await import("./server.js");

const prevVenue = process.env.TAPLIST_IO_VENUE;
const prevToken = process.env.TAPLIST_IO_API_TOKEN;

afterEach(() => {
  if (prevVenue === undefined) delete process.env.TAPLIST_IO_VENUE;
  else process.env.TAPLIST_IO_VENUE = prevVenue;
  if (prevToken === undefined) delete process.env.TAPLIST_IO_API_TOKEN;
  else process.env.TAPLIST_IO_API_TOKEN = prevToken;
  setSetting("taplistIoLastSync", "");
});

const SAMPLE_TAPS: TaplistIoTap[] = [
  {
    id: 54678,
    number: 1,
    label: "IPA Fridge",
    current_keg: {
      status: "on_tap",
      is_on_tap: true,
      is_finished: false,
      full_volume_ml: 19570.6,
      remaining_volume_ml: 19570.6,
      percent_full: 100,
      date_started: "2026-11-03T00:43:16Z",
      beverage: {
        name: "Pine & Pipe",
        beverage_type: "beer",
        abv_percent: 6.3,
        ibu: 111,
        description: "A bold holiday IPA brewed with wild fir tips, Chinook, and Simcoe.",
        picture: {
          resized_url: "https://ik.imagekit.io/taplistio/media/images/pine-pipe.png"
        },
        producer: { name: "Smokey Barrel Brewing", is_homebrew: false },
        style: { style: "IPA" },
        tags: [
          { text: "#HOUSEMADE", enabled: true },
          { text: "#seasonal", enabled: true }
        ]
      }
    }
  },
  {
    id: 54680,
    number: 3,
    label: "IPA fridge",
    current_keg: {
      status: "on_tap",
      is_on_tap: true,
      is_finished: false,
      full_volume_ml: 19570.6,
      remaining_volume_ml: 19570.6,
      percent_full: 100,
      date_started: "2026-11-10T00:00:00Z",
      beverage: {
        name: "Pumpkin Blend Cider",
        beverage_type: "cider",
        abv_percent: 5.1,
        ibu: null,
        description: "Crisp unfiltered cider with pumpkin spices.",
        producer: { name: "Downeast Cider House", is_homebrew: false },
        style: null,
        tags: []
      }
    }
  },
  {
    id: 54682,
    number: 5,
    current_keg: {
      status: "on_tap",
      is_on_tap: true,
      is_finished: false,
      full_volume_ml: 18927.1,
      remaining_volume_ml: 6435.2,
      percent_full: 34,
      date_started: "2026-10-01T12:00:00Z",
      beverage: {
        name: "Oktoberfest MäZen",
        beverage_type: "beer",
        abv_percent: 5.6,
        ibu: 18,
        description: "Malty amber lager.",
        producer: { name: "Smokey Barrel Brewing", is_homebrew: false },
        style: null,
        tags: []
      }
    }
  }
];

test("parseTaplistIoVenue accepts bare slugs and Taplist.io URLs while rejecting invalid paths", () => {
  assert.equal(parseTaplistIoVenue("smokeybarrelbar"), "smokeybarrelbar");
  assert.equal(parseTaplistIoVenue("https://taplist.io/smokeybarrelbar"), "smokeybarrelbar");
  assert.equal(parseTaplistIoVenue("https://webmenu.taplist.io/smokeybarrelbar/"), "smokeybarrelbar");
  assert.equal(parseTaplistIoVenue("https://evil.example.com/smokeybarrelbar"), "");
  assert.equal(parseTaplistIoVenue("../admin"), "");
});

test("mapTaplistIoTap maps homebrew, commercial cider, keg volumes, tags, and ignores generic keg illustrations", () => {
  const tap1 = mapTaplistIoTap(SAMPLE_TAPS[0])!;
  assert.equal(tap1.tap_number, 1);
  assert.equal(tap1.brewery_batch, "Pine & Pipe");
  assert.equal(tap1.maker, "Smokey Barrel Brewing");
  assert.equal(tap1.style, "IPA");
  assert.equal(tap1.abv, 6.3);
  assert.equal(tap1.ibu, 111);
  assert.equal(tap1.keg_size_l, 19.6);
  assert.equal(tap1.remaining_l, 19.6);
  assert.equal(tap1.source_type, "Homebrew");
  assert.equal(tap1.tapped_date, "2026-11-03");
  assert.deepEqual(JSON.parse(tap1.tags), ["HOUSEMADE", "seasonal"]);
  assert.equal(tap1.image_url, "https://ik.imagekit.io/taplistio/media/images/pine-pipe.png");

  const tap3 = mapTaplistIoTap(SAMPLE_TAPS[1])!;
  assert.equal(tap3.source_type, "Commercial");
  assert.equal(tap3.style, "Cider");

  const tap5 = mapTaplistIoTap(SAMPLE_TAPS[2])!;
  assert.equal(tap5.source_type, "Homebrew");
  assert.equal(tap5.keg_size_l, 18.9);
  assert.equal(tap5.remaining_l, 6.4);

  const genericOnly = mapTaplistIoTap({
    number: 2,
    logo_url: "https://newmedia.taplist.io/img/keg?percent=100&color=d77200&type=half-barrel",
    current_keg: {
      status: "on_tap",
      full_volume_ml: 20000,
      remaining_volume_ml: null,
      percent_full: 75,
      beverage: { name: "Test Lager", producer: { name: "Test" } }
    }
  })!;
  assert.equal(genericOnly.image_url, "");
  assert.equal(genericOnly.keg_size_l, 20);
  assert.equal(genericOnly.remaining_l, 15);

  const nullBothVolumes = mapTaplistIoTap({
    number: 4,
    current_keg: {
      status: "on_tap",
      full_volume_ml: 19000,
      remaining_volume_ml: null,
      percent_full: null,
      beverage: { name: "Full Default Ale", producer: { name: "Test" } }
    }
  })!;
  assert.equal(nullBothVolumes.remaining_l, 19);

  // Handles beyond TAP_COUNT (7) are ignored to preserve the 1–7 invariant
  assert.equal(
    mapTaplistIoTap({
      number: 8,
      current_keg: { status: "on_tap", beverage: { name: "Out of Range" } }
    }),
    null
  );
});

test("syncTapsFromTaplistIo upserts active taps, localizes artwork, preserves Keeper notes & same-beer local image, and clears stale handles", async () => {
  process.env.TAPLIST_IO_VENUE = "https://taplist.io/smokeybarrelbar";
  process.env.TAPLIST_IO_API_TOKEN = "secret-test-token";

  // Seed a Keeper note on tap 1 and a stale beer on tap 6
  db.prepare(`
    INSERT INTO taps (tap_number, brewery_batch, keg_size_l, remaining_l, source_type, notes, image_url)
    VALUES (1, 'Pine & Pipe', 19, 10, 'Homebrew', 'Keeper tap note', '/api/media/images/keeper-pine.jpg')
    ON CONFLICT(tap_number) DO UPDATE SET
      brewery_batch = excluded.brewery_batch,
      notes = excluded.notes,
      image_url = excluded.image_url
  `).run();
  db.prepare(`
    INSERT INTO taps (tap_number, brewery_batch, keg_size_l, remaining_l, source_type, tapped_date, flavors, base_ingredient)
    VALUES (6, 'Old Stale Beer', 19, 12, 'Commercial', '2026-01-01', '["Citrus"]', '2-Row')
    ON CONFLICT(tap_number) DO UPDATE SET
      brewery_batch = excluded.brewery_batch,
      remaining_l = excluded.remaining_l,
      tapped_date = excluded.tapped_date,
      flavors = excluded.flavors,
      base_ingredient = excluded.base_ingredient
  `).run();

  let authHeader = "";
  let localizeCalls = 0;
  const result = await syncTapsFromTaplistIo({
    force: true,
    fetcher: async (_url, init) => {
      authHeader = String((init?.headers as Record<string, string>)?.Authorization ?? "");
      return { ok: true, status: 200, json: async () => SAMPLE_TAPS };
    },
    localize: async () => {
      localizeCalls += 1;
      return "/api/media/images/localized-tap.png";
    }
  });

  assert.equal(authHeader, "token secret-test-token");
  assert.equal(result.configured, true);
  assert.equal(result.skipped, false);
  assert.equal(result.cleared >= 1, true);
  // Tap 1 already had a local image for the same beer so localize should not overwrite it
  assert.equal(localizeCalls, 0);

  const tap1 = db.prepare("SELECT * FROM taps WHERE tap_number = 1").get() as Record<string, unknown>;
  assert.equal(tap1.brewery_batch, "Pine & Pipe");
  assert.equal(tap1.notes, "Keeper tap note");
  assert.equal(tap1.image_url, "/api/media/images/keeper-pine.jpg");
  assert.equal(tap1.abv, 6.3);
  assert.equal(tap1.ibu, 111);

  const tap5 = db.prepare("SELECT * FROM taps WHERE tap_number = 5").get() as Record<string, unknown>;
  assert.equal(tap5.brewery_batch, "Oktoberfest MäZen");
  assert.equal(tap5.remaining_l, 6.4);

  const tap6 = db.prepare("SELECT * FROM taps WHERE tap_number = 6").get() as Record<string, unknown>;
  assert.equal(tap6.brewery_batch, "");
  assert.equal(tap6.remaining_l, 0);
  assert.equal(tap6.tapped_date, null);
  assert.equal(tap6.flavors, "[]");
  assert.equal(tap6.base_ingredient, "");

  // Subsequent non-forced call within 5-minute TTL is skipped
  const second = await syncTapsFromTaplistIo({
    force: false,
    fetcher: async () => {
      throw new Error("should not fetch inside TTL");
    }
  });
  assert.equal(second.skipped, true);

  // An invalid non-array upstream response throws and leaves existing taps intact
  await assert.rejects(
    syncTapsFromTaplistIo({
      force: true,
      fetcher: async () => ({ ok: true, status: 200, json: async () => ({ error: "bad payload" }) })
    }),
    /Unexpected response from Taplist\.io/
  );
  const tap1StillActive = db.prepare("SELECT brewery_batch FROM taps WHERE tap_number = 1").get() as { brewery_batch: string };
  assert.equal(tap1StillActive.brewery_batch, "Pine & Pipe");

  // A valid empty lineup clears previously synced taps
  const emptyRes = await syncTapsFromTaplistIo({
    force: true,
    fetcher: async () => ({ ok: true, status: 200, json: async () => [] })
  });
  assert.equal(emptyRes.cleared >= 1, true);
  const tap1AfterEmpty = db.prepare("SELECT brewery_batch, remaining_l FROM taps WHERE tap_number = 1").get() as {
    brewery_batch: string;
    remaining_l: number;
  };
  assert.equal(tap1AfterEmpty.brewery_batch, "");
  assert.equal(tap1AfterEmpty.remaining_l, 0);
});

test("POST /api/taps/sync requires Keeper admin auth and never leaks Taplist.io secrets", async () => {
  const guestRes = await app.inject({ method: "POST", url: "/api/taps/sync", payload: { force: true } });
  assert.equal(guestRes.statusCode, 401);

  delete process.env.TAPLIST_IO_VENUE;
  delete process.env.TAPLIST_IO_API_TOKEN;
  const token = createTestAdminToken();
  const unconfRes = await app.inject({
    method: "POST",
    url: "/api/taps/sync",
    headers: { authorization: `Bearer ${token}` },
    payload: { force: true }
  });
  assert.equal(unconfRes.statusCode, 400);

  process.env.TAPLIST_IO_VENUE = "smokeybarrelbar";
  process.env.TAPLIST_IO_API_TOKEN = "secret-never-leak-me";
  setSetting("taplistIoLastSync", "2026-11-28T21:00:00.000Z");
  const settingsRes = await app.inject({
    method: "GET",
    url: "/api/settings",
    headers: { authorization: `Bearer ${token}` }
  });
  assert.equal(settingsRes.statusCode, 200);
  const body = settingsRes.json() as Record<string, unknown>;
  assert.equal(body.taplistIoConfigured, true);
  assert.equal(body.taplistIoLastSync, "2026-11-28T21:00:00.000Z");
  assert.equal(settingsRes.body.includes("secret-never-leak-me"), false);
});
