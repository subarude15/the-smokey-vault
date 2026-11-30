import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { createMerch, deleteMerch, getMerch, listMerch, SpeakeasyError, updateMerch } from "./speakeasy.js";
import {
  buildMerchDeepLink,
  parseMerchIdFromSearch,
  syncMerchDeepLinkUrl,
  withMerchSearchParam
} from "../client/src/merch-deep-link.ts";
import {
  buildMerchSharePayload,
  merchPhotos,
  shareOrCopyMerchLink
} from "../client/src/merch-share.ts";

const root = process.cwd();

test("merch CRUD persists up to two photos, supports editing, and preserves untouched fields on partial updates", () => {
  const created = createMerch({
    name: `Barrel Shirt ${Date.now()}`,
    description: "Screen-printed in-house",
    suggested_donation: "$25",
    image_url: "/api/media/images/front.webp",
    image_url_2: "/api/media/images/back.webp"
  });

  try {
    assert.equal(created.image_url, "/api/media/images/front.webp");
    assert.equal(created.image_url_2, "/api/media/images/back.webp");
    assert.equal(created.is_available, 1);

    // Partial toggle preserves both photos and copy.
    const hidden = updateMerch(created.id, { is_available: 0 });
    assert.equal(hidden.is_available, 0);
    assert.equal(hidden.image_url, "/api/media/images/front.webp");
    assert.equal(hidden.image_url_2, "/api/media/images/back.webp");
    assert.equal(hidden.name, created.name);

    // Full edit updates copy and photos, and can clear photo 2.
    const edited = updateMerch(created.id, {
      name: `${created.name} v2`,
      description: "Updated heavy cotton",
      suggested_donation: "$30",
      image_url: "/api/media/images/front-v2.webp",
      image_url_2: "",
      is_available: 1
    });
    assert.equal(edited.name, `${created.name} v2`);
    assert.equal(edited.description, "Updated heavy cotton");
    assert.equal(edited.suggested_donation, "$30");
    assert.equal(edited.image_url, "/api/media/images/front-v2.webp");
    assert.equal(edited.image_url_2, "");
    assert.equal(edited.is_available, 1);
  } finally {
    deleteMerch(created.id);
  }
});

test("getMerch and listMerch hide unavailable items from guests while keeping them visible to Keepers", () => {
  const item = createMerch({
    name: `Draft Hoodie ${Date.now()}`,
    is_available: 0,
    image_url: "/api/media/images/hoodie-1.webp",
    image_url_2: "/api/media/images/hoodie-2.webp"
  });

  try {
    // Guest cannot fetch unavailable item directly or via list.
    assert.throws(
      () => getMerch(item.id, false),
      (err: unknown) => err instanceof SpeakeasyError && err.statusCode === 404
    );
    assert.equal(listMerch(false).some((row) => row.id === item.id), false);

    // Keeper can inspect unavailable item directly and in list.
    const keeperView = getMerch(item.id, true);
    assert.equal(keeperView.id, item.id);
    assert.equal(keeperView.image_url_2, "/api/media/images/hoodie-2.webp");
    assert.equal(listMerch(true).some((row) => row.id === item.id), true);

    // Invalid IDs return 404.
    assert.throws(
      () => getMerch(Number.NaN, true),
      (err: unknown) => err instanceof SpeakeasyError && err.statusCode === 404
    );
    assert.throws(
      () => getMerch(-5, true),
      (err: unknown) => err instanceof SpeakeasyError && err.statusCode === 404
    );
  } finally {
    deleteMerch(item.id);
  }
});

test("merch deep-link helpers parse, build, merge, and sync ?merch=<id> cleanly", () => {
  assert.equal(parseMerchIdFromSearch("?merch=42"), 42);
  assert.equal(parseMerchIdFromSearch("?foo=1&merch=7&bar=2"), 7);
  assert.equal(parseMerchIdFromSearch("?merch=0"), null);
  assert.equal(parseMerchIdFromSearch("?merch=abc"), null);
  assert.equal(parseMerchIdFromSearch(""), null);

  assert.equal(
    buildMerchDeepLink("http://vault.local:3000", "/", 18),
    "http://vault.local:3000/?merch=18"
  );
  assert.equal(withMerchSearchParam("?foo=1", 9), "?foo=1&merch=9");
  assert.equal(withMerchSearchParam("?foo=1&merch=9", null), "?foo=1");
  assert.equal(withMerchSearchParam("?merch=9", null), "");

  const pushed: string[] = [];
  const replaced: string[] = [];
  const fakeHistory = {
    pushState: (_s: unknown, _t: string, url?: string | URL | null) => { pushed.push(String(url)); },
    replaceState: (_s: unknown, _t: string, url?: string | URL | null) => { replaced.push(String(url)); }
  };
  syncMerchDeepLinkUrl({ pathname: "/", search: "" }, fakeHistory, 12, "push");
  assert.deepEqual(pushed, ["/?merch=12"]);
  syncMerchDeepLinkUrl({ pathname: "/", search: "?merch=12" }, fakeHistory, null, "replace");
  assert.deepEqual(replaced, ["/"]);
});

test("merchPhotos returns 0, 1, or 2 deduplicated non-empty photos", () => {
  assert.deepEqual(merchPhotos({ image_url: "", image_url_2: "" }), []);
  assert.deepEqual(merchPhotos({ image_url: "/a.webp", image_url_2: "" }), ["/a.webp"]);
  assert.deepEqual(merchPhotos({ image_url: "", image_url_2: "/b.webp" }), ["/b.webp"]);
  assert.deepEqual(merchPhotos({ image_url: "/a.webp", image_url_2: "/b.webp" }), ["/a.webp", "/b.webp"]);
  assert.deepEqual(merchPhotos({ image_url: "/a.webp", image_url_2: "/a.webp" }), ["/a.webp"]);
});

test("shareOrCopyMerchLink prefers Web Share, handles cancel, falls back to clipboard, then visible URL", async () => {
  const payload = buildMerchSharePayload(
    { name: "Barrel Pint Glass", suggested_donation: "$15" },
    "http://vault.local/?merch=4"
  );
  assert.equal(payload.title, "Barrel Pint Glass");
  assert.equal(payload.text, "Barrel Pint Glass — $15");
  assert.equal(payload.url, "http://vault.local/?merch=4");

  let sharedData: { title?: string; text?: string; url?: string } | null = null;
  const shared = await shareOrCopyMerchLink(payload, {
    canShare: true,
    share: async (data) => { sharedData = data; }
  });
  assert.equal(shared, "shared");
  assert.deepEqual(sharedData, payload);

  const cancelled = await shareOrCopyMerchLink(payload, {
    canShare: true,
    share: async () => {
      const err = new Error("User cancelled");
      err.name = "AbortError";
      throw err;
    }
  });
  assert.equal(cancelled, "cancelled");

  let copiedText = "";
  const copied = await shareOrCopyMerchLink(payload, {
    canShare: false,
    clipboardWrite: async (text) => { copiedText = text; }
  });
  assert.equal(copied, "copied");
  assert.equal(copiedText, payload.url);

  const fallback = await shareOrCopyMerchLink(payload, {
    canShare: false,
    clipboardWrite: async () => { throw new Error("No clipboard on HTTP"); }
  });
  assert.equal(fallback, "fallback");
});

test("MerchPage uses shared ImageField for 2 photos, supports editing, and App wires ?merch= deep links", () => {
  const merchPage = readFileSync(join(root, "client/src/MerchPage.tsx"), "utf8");
  const appSrc = readFileSync(join(root, "client/src/App.tsx"), "utf8");

  const imageFieldMatches = merchPage.match(/<ImageField\b/g) ?? [];
  assert.equal(imageFieldMatches.length, 2, "MerchPage editor should render two shared ImageField upload slots");
  assert.match(merchPage, /image_url_2/);
  assert.match(merchPage, /saveEdit/);
  assert.match(merchPage, /shareOrCopyMerchLink/);
  assert.match(appSrc, /parseMerchIdFromSearch/);
  assert.match(appSrc, /syncMerchDeepLinkUrl/);
});
