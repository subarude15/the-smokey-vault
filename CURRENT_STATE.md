# Smokey Vault — Current Development State

Last updated: 2026-12-19

## Current position

Most recently ready for review:
- **Keeper Scan Inline Existing-Bottle Prompt & Laptop Bluetooth/USB Support** (`src/scan-session.ts`, `src/server.ts`, `client/src/ScanSession.tsx`, `client/src/ScanSessionScanner.tsx`, `client/src/BluetoothScanPanel.tsx`, `client/src/bluetooth-scanner.ts`, `client/src/App.tsx`, `client/src/styles.css`, `src/scan-session.test.ts`, `src/bluetooth-scanner.test.ts`). Prevents scans on the Scan tab from accidentally jumping into Legacy Single Scan / Bottle Detail (gating Single-bottle lookup behind an explicit button and auto-launching Shelf Scan when a Bluetooth/USB trigger is pulled on the landing page), adds an inline Shelf Scan prompt ("Add X bottles to Y's existing inventory?") via `promptExisting` + `POST /api/admin/inventory/scan-session/add-existing` (with `−/+/+1/+2/+6/+12`, same-bottle rescan bump, next-bottle auto-confirm, Skip, and Undo), and hardens laptop/desktop Bluetooth & USB HID browsers (trailing CRLF Enter suppression + camera-blocked 1-click switch).
- **Keeper Bluetooth Barcode Scanner Mode (Camera vs Bluetooth HID)** (merged #201). Adds persisted Camera / Bluetooth HID scanner input to Shelf Scan and Single Scan with rapid-fire scan queuing.
- **Guest bartender tips on Tips page** (`src/speakeasy-shared.ts`, `client/src/TipJarPage.tsx`, `client/src/App.tsx`, `src/guest-bartender-tips.test.ts`). Keeper guest-bartender Cash App / Venmo / PayPal / Apple Cash publish through existing `PUBLIC_SETTING_KEYS` + `/api/house`; Tips shows tip handles only when enabled with a handle set, and Keeper `saveSettings` now syncs into `house.settings` so Tip Jar updates without a reload. Guests still cannot write settings.
- **Fix: Guest "On Tap" links bounced to Home** (`client/src/shell-nav.ts`, `src/shell-nav.test.ts`). `PAGE_TAB` no longer maps `taps → brewery`, so switching off the guest Brewery Lab tab no longer silently disables the On Tap page that the Overview stat card / "All handles" link to. Also reverts the broken `dada68b` App.tsx edit (duplicated `navigate` body → client build failure).
- **Merch 2-Photo Uploads, Editing & Deep-Link Sharing** (`src/db.ts`, `src/speakeasy-shared.ts`, `src/speakeasy.ts`, `src/server.ts`, `client/src/merch-deep-link.ts`, `client/src/merch-share.ts`, `client/src/MerchPage.tsx`, `client/src/App.tsx`, `client/src/styles.css`, `src/merch.test.ts`). Adds `merch_items.image_url_2` (migrated via `ensureColumn`), replaces the URL-only merch input with two shared `ImageField` upload slots (phone camera, file picker, paste, drag/drop, optional URL), adds Keeper editing + availability control, adds a focused merch detail view with 2-photo switcher & full-size lightbox, and wires guest-safe `GET /api/merch/:id` + `?merch=<id>` deep-link sharing (Web Share API → Clipboard → selectable URL fallback).
- **Taplist.io → On Tap (`taps`) Sync** (`src/taplist_io.ts`, `src/taplist_io.test.ts`, `src/server.ts`, `client/src/App.tsx`, `docker-compose.yml`, `.env.example`). Adds env-configured one-way Taplist.io venue tap sync (`TAPLIST_IO_VENUE`, `TAPLIST_IO_API_TOKEN`) via `POST /api/taps/sync` (Keeper-only), boot auto-sync, and 5-minute TTL caching, localizing custom artwork while preserving Keeper tap notes and same-beer local uploads. Brewfather Brewery Lab sync remains untouched.
- **Tasting-Notes Hit Limit & Product-URL Prioritization** (`src/ingestion/enrichment/execute-tasting-notes.ts`, `src/ingestion/enrichment/tasting-notes-page-extract.test.ts`). Raises tasting-notes `searchWebHits` limit from 8 → 15 so noisy multi-engine results in positions #1–#8 do not truncate official producer product pages at #9–#15, and prioritizes deeper official product URLs (e.g. `/whiskies/bourbon`) ahead of bare root homepages (`/`) when selecting pages to fetch.
- **Retrieval Query Hygiene: Parenthetical Brands, Variant/DISCO Noise & Heritage Years** (`src/ingestion/enrichment/search-query.ts`, `src/searxng-search-resilience.test.ts`). Strips parenthetical parent-company annotations in `brandCoreToken()` (e.g. `Old Forester (Brown-Forman)` → `Old Forester`), drops `variant`/`disco` retrieval noise, and preserves 4-digit heritage/expression years (`1700–2099`, e.g. `1920`, `1908`, `1942`, `1792`) while still filtering bare volume numbers (`375`, `750`, `1750`).
- **Figranium Circuit Breaker** (`src/figranium.ts`, `src/figranium-circuit-breaker.test.ts`). Opens a 3-minute cooldown after 2 consecutive Figranium network/timeout/5xx failures so an unreachable or timing-out Figranium service fails fast in 0ms instead of stalling the concurrency-1 enrichment worker for 120s per PLCB bottle; resets automatically on any successful task or health check.
- **Official Product Page Fetching for Tasting Notes** (`src/ingestion/enrichment/execute-tasting-notes.ts`, `src/ingestion/enrichment/tasting-notes-page-extract.test.ts`). Fetches up to 2 authoritative (`official`/`importer`/`regulatory`) product pages via `fetchBoundedPageHtml` and appends a bounded tasting-notes-focused plain-text excerpt (`extractTastingNotesExcerptFromHtml`) to the search snippet before calling `extractOfficialTastingNotes`, eliminating missed official notes caused by truncated 120-char SearXNG snippets while keeping retailer/UGC pages excluded.
- **Blank-Brand Multi-Word GTIN Identification & SearXNG Probe Timeout** (`src/ingestion/enrichment/plan.ts`, `src/ingestion/enrichment/plan.test.ts`, `src/ingestion/web-search.ts`). Allows enrichment (`identified: true`) when `brand` is blank (e.g. Iowa catalog scans) if `name` has ≥2 alphabetic tokens, `product_type` is trusted, and `upc` is a trusted valid GTIN checksum — without mutating the Keeper's `brand` column. Also raises `probeSearxngConnectivity` default timeout from 3s to 6s so occasional 3–4s upstream engine stalls do not falsely report `unreachable`.
- **Vision Verifier Downscaling & Lookup-Image Provenance Guard** (`src/ingestion/enrichment/image-verify.ts`, `src/ingestion/enrichment/image-verify.test.ts`, `src/ingestion/jobs/image-job.ts`, `src/ingestion/jobs/enrichment-availability.ts`, `src/enrichment-backfill.test.ts`). Downscales high-resolution candidate images to ≤768px JPEG before Ollama vision verification (preventing 4096-token context overflows and timeouts without altering persisted full-resolution media), and passes `(entityType, entityId)` to `inventoryHasUserImage` in `image-job.ts` and `enrichment-availability.ts` so lookup-sourced local images are not misclassified as user uploads during `includeNoResult` backfill retries.
- **Admin Backfill Retry for Prior No-Result Tasting Notes & Images** (`src/ingestion/jobs/enqueue.ts`, `src/ingestion/jobs/enrichment-backfill.ts`, `src/server.ts`, `client/src/EnrichmentMaintenance.tsx`, `src/enrichment-backfill.test.ts`). Adds opt-in `includeNoResult` (`GET ?include_no_result=1`, `POST { includeNoResult: true }`, and Keeper toggle in **Enrichment maintenance**) so bottles whose tasting-note or image jobs previously completed with `no_result` (e.g. while SearXNG was degraded) can be re-queued without touching Keeper-uploaded photos or already-complete content.
- **PR188** — Enrichment image SVG/icon filtering + empty-result Brave Image Search fallback, clean 2-tier tasting-notes queries (`buildTastingNotesQueries`), and conservative parent-company official domain matching (`tasting-notes-sources.ts`).
- **PR187** — SearXNG engine-failure detection (`unresponsive_engines`), 2-minute backoff circuit breaker, functional health probe (`q=wikipedia`), Keeper degraded warning, shared `ollamaChatUrl()`, and opt-in `BRAVE_SEARCH_API_KEY` fallback.
- **Barcode Lookup Corroboration & Non-Beverage Guards** (`src/fwgs.ts`, `src/ingestion/catalogs/upcitemdb.ts`, `src/barcode-lookup-guards.test.ts`). Prevents FWGS UPC lookups from grabbing unrelated featured/fallback products (e.g., Everclear returned for Buffalo Trace `080244009250`) by requiring explicit UPC corroboration in JSON-LD or product-card markup (`parseFwgsBarcodeHtml`), and blocks non-beverage/hardware merchandise (e.g., bolts returned for Ardbeg `083300072045`) or mismatched UPCs in `lookupUpcItemDb`.

Previously ready / merged:
- **PR185** — Keeper Physical Re-Inventory (Zero Shelf Counts + 0-in-Stock Workflow).
- **PR184** — Fix Homepage Hero Gradient Obscuring Text.
- **PR183** — Remove redundant homepage hero-lede.
- **PR182** — Editable Homepage Message + Mobile Hero Layout.
- **PR181** — Keeper tap reassignment (move/swap by exchanging `tap_number`, preserving row `id`; TapReassignModal portals to `document.body`).
- **PR180** — Patron visit history + daily check-in log.
- **PR179** — Barcode-first label scan pipeline (`identifyFromLabelImageBuffer`).
- **PR178** — Optional Ollama → Gemini AI fallback (`callLlm`).
- **PR177** — Per-event RSVP tracker.
- Guest contact confirmation copy; guest message email via `MESSAGE_NOTIFICATION_EMAILS`.
- **PR174** — Brewery water chemistry and mash pH guidance.
- **PR173** — Keeper-only brew sheet PDF.
- **PR172** — Smokey Barrel brew sheet preview.
- **PR171** — Brew recipe library and Brew Again.
- **PR170** — Keeper Brew Sheet Builder.
- **PR169** — AI brew recipe parser.
- **PR168** — Keeper-only brew sheet foundation.
- **PR165** — Conversational AI Mixologist phase 3.
- **PR160** — Interface Depth & Motion System (sticky hero underlap since rolled back for message clearance).

Next planned:
- PR163 remaining precedence/ownership and PR164 Keeper progressive scanner UX.
- Live NAS/mobile verify French 75 photo framing after deploy.

## Recent architectural decisions

- Physical re-inventory (`src/inventory-recount.ts`): `POST /api/admin/inventory/zero-counts` (`confirm: "ZERO"`) zeroes `stock_count = 0, fill_level = 0` (`spirits`), `bottle_count = 0` (`wines`), and/or `count = 0` (`packaged_beer`) in one transaction with an admin audit event, never deleting rows or caches (no bulk purge). `isSpiritEmpty` and `spiritOnShelf` treat `stock_count <= 0` as empty/off-shelf; `saveScanSessionBottle` sets `fill_level = 100` when incrementing a spirit `0 → 1` (with full snapshot Undo). Guest responses expose coarse `out_of_stock` on `wines` as well as `spirits`/`packaged_beer`; automatic Restock skips `0`-stock items (`isZeroStockShelfItem`) while keeping empty open spirit bottles (`stock_count = 1, fill_level = 0`) and Wanted items.

- Homepage hero→content: normal document flow. No sticky pin, no runway hold, no upward content scrim. Intentional seam is `.home-content` padding + hairline border on the content plane only. `--hero-pad-bottom` is breathing room, not an underlap reserve.

- Homepage message: reuse `settings` + `PUBLIC_SETTING_KEYS` (`homepage_message`, `homepage_message_enabled`). Sanitize on write (`src/homepage-message.ts`); React text nodes for display (no HTML). Disable hides without clearing for Guest and Keeper. Time-of-day `overviewGreeting` eyebrow stays independent of the configurable message; static hero-lede removed in #183 (`overviewHeroCopy` remains empty-house fallback only).

- Tap reassignment swaps `tap_number` between existing tap rows inside a SQLite transaction (temp negative number avoids UNIQUE collisions). Beer content, enrichment jobs, reviews, and votes stay on the same `taps.id`. Empty destination = move; occupied = swap (with Keeper confirm). No schema migration.

- Patron check-ins: `patron_visits` stores dated rows (`id`, `patron_id`, `checked_in_at` UTC ISO). `visit_count` remains the leaderboard source of truth and must stay ≥ recorded dated rows (`updatePatron` enforces this). Legacy surplus = `visit_count - COUNT(visits)`. Vault-day rollover (4 AM) and Keeper time labels use `America/New_York`, not host/browser TZ (DST can make a vault day 23h or 25h). Same vault-day repeats need Keeper confirmation (`force` / `confirm_duplicate`). Void removes a specific visit row and decrements count; Minus only reduces legacy surplus. Invalid `?date=` on the Visit Log is HTTP 400.

- Label scan: `src/scan_label_pipeline.ts` is the composition root for image label routes. Exact catalog hits bypass all AI. Production should set `OLLAMA_VISION_MODEL=qwen2.5vl:7b`.

- AI client: `src/ai_client.ts` owns `callLlm` / `requestAi`. `AI_FALLBACK_PROVIDER` is opt-in.

- Per-event RSVPs: `event_rsvps` is the master guest list for one event. `event_subscribers` stays the future-events invite list.

- Brew sheets (PR168–PR174): `brew_recipes` / `brew_sessions` separate from homebrew `brews` log.

- Guest inventory/enrichment responses stay server-allowlisted; coarse availability only.
- App routing remains state-based in `App.tsx`.

## Known issues / follow-ups

- Evidence-only beer discovery: open a focused PR only when production shows a reproducible gap.
- Live NAS/mobile verify cocktail photo framing after deploy.
- Live mobile browser glance after underlap-fix deploy (automation covers computed styles + screenshots; real device still worth a look).
- PR163 remaining: Keeper-review conflict rules beyond decoded-UPC precedence.
- PR164: progressive Keeper scanner UX (Read front label on miss).

## Handoff

Future coding agents should read, in order:

1. `AGENTS.md`
2. `CURRENT_STATE.md` (this file)
3. The relevant `ROADMAP.md` entry
4. Current implementation and tests for the feature

Then implement against the **current** architecture, not outdated roadmap wording.
