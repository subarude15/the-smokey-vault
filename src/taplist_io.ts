/**
 * One-way Taplist.io → On Tap (`taps`) sync.
 * Enabled only when TAPLIST_IO_VENUE and TAPLIST_IO_API_TOKEN are set.
 * Never logs or exposes credentials; localizes artwork and preserves Keeper notes.
 */
import { TAP_COUNT } from "./catalog.js";
import { db, getSetting, setSetting } from "./db.js";
import { isLocalImagePath, localizeImage } from "./images.js";

export const TAPLIST_IO_API_BASE = "https://api.taplist.io/api/v1";
export const TAPLIST_IO_SYNC_TTL_MS = 5 * 60_000;
const FETCH_TIMEOUT_MS = 15_000;

export type TaplistIoPicture = {
  url?: string | null;
  resized_url?: string | null;
  thumbnail_url?: string | null;
};

export type TaplistIoProducer = {
  name?: string | null;
  is_homebrew?: boolean | null;
};

export type TaplistIoStyle = {
  style?: string | null;
};

export type TaplistIoTag = {
  text?: string | null;
  text_to_display?: string | null;
  enabled?: boolean | null;
};

export type TaplistIoBeverage = {
  name?: string | null;
  full_name?: string | null;
  beverage_type?: string | null;
  abv_percent?: number | null;
  ibu?: number | null;
  description?: string | null;
  logo_url?: string | null;
  external_picture_url?: string | null;
  picture?: TaplistIoPicture | null;
  producer?: TaplistIoProducer | null;
  style?: TaplistIoStyle | string | null;
  tags?: TaplistIoTag[] | null;
};

export type TaplistIoKeg = {
  beverage?: TaplistIoBeverage | null;
  keg_description?: string | null;
  date_started?: string | null;
  full_volume_ml?: number | null;
  remaining_volume_ml?: number | null;
  percent_full?: number | null;
  status?: string | null;
  current_tap_number?: number | null;
  is_on_tap?: boolean | null;
  is_finished?: boolean | null;
  logo_url?: string | null;
};

export type TaplistIoTap = {
  id?: number | null;
  number?: number | null;
  label?: string | null;
  logo_url?: string | null;
  current_keg?: TaplistIoKeg | null;
};

export type TaplistIoSyncResult = {
  configured: boolean;
  skipped: boolean;
  inserted: number;
  updated: number;
  cleared: number;
  lastSync: string | null;
};

export class TaplistIoError extends Error {
  statusCode: number;
  constructor(message: string, statusCode = 502) {
    super(message);
    this.statusCode = statusCode;
  }
}

type FetchLike = (input: string, init?: RequestInit) => Promise<Pick<Response, "ok" | "status" | "json">>;

const VENUE_SLUG_RE = /^[a-z0-9][a-z0-9_-]{0,80}$/i;

/**
 * Normalize TAPLIST_IO_VENUE: accepts either a bare venue slug (`smokeybarrelbar`)
 * or a Taplist.io URL (`https://taplist.io/smokeybarrelbar`).
 */
export function parseTaplistIoVenue(raw: string | undefined): string {
  const trimmed = String(raw ?? "").trim();
  if (!trimmed) return "";
  if (VENUE_SLUG_RE.test(trimmed)) return trimmed.toLowerCase();
  try {
    const parsed = new URL(trimmed);
    const host = parsed.hostname.toLowerCase();
    if (host !== "taplist.io" && !host.endsWith(".taplist.io")) return "";
    const segment = parsed.pathname.split("/").map((s) => s.trim()).filter(Boolean)[0] ?? "";
    return VENUE_SLUG_RE.test(segment) ? segment.toLowerCase() : "";
  } catch {
    return "";
  }
}

export function getTaplistIoCredentials() {
  return {
    venue: parseTaplistIoVenue(process.env.TAPLIST_IO_VENUE),
    apiToken: process.env.TAPLIST_IO_API_TOKEN?.trim() || ""
  };
}

export function isTaplistIoConfigured(): boolean {
  const { venue, apiToken } = getTaplistIoCredentials();
  return Boolean(venue && apiToken);
}

export function taplistIoLastSync(): string | null {
  return getSetting("taplistIoLastSync") || null;
}

function text(value: unknown): string {
  return String(value ?? "").trim();
}

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

function dateIso(value: unknown): string | null {
  const raw = text(value);
  if (!raw) return null;
  if (/^\d{4}-\d{2}-\d{2}/.test(raw)) return raw.slice(0, 10);
  const parsed = Date.parse(raw);
  return Number.isFinite(parsed) ? new Date(parsed).toISOString().slice(0, 10) : null;
}

function isGenericKegIllustration(url: string): boolean {
  try {
    const u = new URL(url);
    return u.hostname.toLowerCase() === "newmedia.taplist.io" && u.pathname.startsWith("/img/");
  } catch {
    return false;
  }
}

function pickTaplistImageUrl(tap: TaplistIoTap, keg: TaplistIoKeg, bev: TaplistIoBeverage): string {
  const candidates = [
    bev.picture?.resized_url,
    bev.picture?.url,
    bev.logo_url,
    bev.external_picture_url,
    keg.logo_url,
    tap.logo_url
  ];
  for (const raw of candidates) {
    const url = text(raw);
    if (!url || !/^https?:\/\//i.test(url)) continue;
    if (isGenericKegIllustration(url)) continue;
    return url;
  }
  return "";
}

function extractTags(bev: TaplistIoBeverage): string[] {
  if (!Array.isArray(bev.tags)) return [];
  const out: string[] = [];
  const seen = new Set<string>();
  for (const tag of bev.tags) {
    if (tag?.enabled === false) continue;
    const raw = text(tag?.text_to_display || tag?.text).replace(/^#+/, "").trim();
    if (!raw) continue;
    const key = raw.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(raw);
  }
  return out;
}

function inferSourceType(bev: TaplistIoBeverage, tags: string[]): "Homebrew" | "Commercial" {
  if (bev.producer?.is_homebrew === true) return "Homebrew";
  if (tags.some((t) => /^(housemade|homebrew|house-made)$/i.test(t))) return "Homebrew";
  const maker = text(bev.producer?.name).toLowerCase();
  if (maker.includes("smokey barrel")) return "Homebrew";
  return "Commercial";
}

function resolveStyle(bev: TaplistIoBeverage): string {
  if (typeof bev.style === "string" && bev.style.trim()) return bev.style.trim();
  if (bev.style && typeof bev.style === "object" && text(bev.style.style)) {
    return text(bev.style.style);
  }
  const bevType = text(bev.beverage_type).toLowerCase();
  if (bevType === "cider") return "Cider";
  if (bevType === "mead") return "Mead";
  if (bevType === "seltzer") return "Hard Seltzer";
  if (bevType === "kombucha") return "Kombucha";
  if (bevType === "soda") return "Soda";
  if (bevType === "coffee") return "Coffee";
  return "";
}

export type MappedTapRow = {
  tap_number: number;
  keg_size_l: number;
  remaining_l: number;
  source_type: "Homebrew" | "Commercial";
  brewery_batch: string;
  style: string;
  abv: number;
  ibu: number;
  tapped_date: string | null;
  maker: string;
  tasting_notes: string;
  tags: string;
  image_url: string;
};

export function mapTaplistIoTap(tap: TaplistIoTap): MappedTapRow | null {
  const num = Number(tap.number ?? tap.current_keg?.current_tap_number);
  if (!Number.isInteger(num) || num < 1 || num > TAP_COUNT) return null;

  const keg = tap.current_keg;
  const bev = keg?.beverage;
  const active = Boolean(
    keg &&
    bev &&
    text(bev.name || bev.full_name) &&
    keg.is_on_tap !== false &&
    keg.is_finished !== true &&
    (!keg.status || keg.status.toLowerCase() === "on_tap")
  );

  if (!active || !keg || !bev) {
    return {
      tap_number: num,
      keg_size_l: 19,
      remaining_l: 0,
      source_type: "Commercial",
      brewery_batch: "",
      style: "",
      abv: 0,
      ibu: 0,
      tapped_date: null,
      maker: "",
      tasting_notes: "",
      tags: "[]",
      image_url: ""
    };
  }

  const fullMl =
    keg.full_volume_ml !== null && keg.full_volume_ml !== undefined
      ? Number(keg.full_volume_ml)
      : Number.NaN;
  const kegSizeL = Number.isFinite(fullMl) && fullMl > 0 ? round1(fullMl / 1000) : 19;

  let remainingL = kegSizeL;
  const remMl =
    keg.remaining_volume_ml !== null && keg.remaining_volume_ml !== undefined
      ? Number(keg.remaining_volume_ml)
      : Number.NaN;
  const pct =
    keg.percent_full !== null && keg.percent_full !== undefined
      ? Number(keg.percent_full)
      : Number.NaN;
  if (Number.isFinite(remMl) && remMl >= 0) {
    remainingL = Math.min(kegSizeL, round1(remMl / 1000));
  } else if (Number.isFinite(pct) && pct >= 0) {
    remainingL = Math.min(kegSizeL, round1(kegSizeL * (pct / 100)));
  }

  const abvNum = Number(bev.abv_percent);
  const ibuNum = Number(bev.ibu);
  const tags = extractTags(bev);

  return {
    tap_number: num,
    keg_size_l: kegSizeL,
    remaining_l: remainingL,
    source_type: inferSourceType(bev, tags),
    brewery_batch: text(bev.name || bev.full_name),
    style: resolveStyle(bev),
    abv: Number.isFinite(abvNum) && abvNum > 0 ? round1(abvNum) : 0,
    ibu: Number.isFinite(ibuNum) && ibuNum > 0 ? Math.round(ibuNum) : 0,
    tapped_date: dateIso(keg.date_started),
    maker: text(bev.producer?.name),
    tasting_notes: text(bev.description || keg.keg_description),
    tags: JSON.stringify(tags),
    image_url: pickTaplistImageUrl(tap, keg, bev)
  };
}

export async function fetchTaplistIoTaps(fetcher: FetchLike = fetch): Promise<TaplistIoTap[]> {
  const { venue, apiToken } = getTaplistIoCredentials();
  if (!venue || !apiToken) {
    throw new TaplistIoError("Taplist.io is not configured", 400);
  }
  const url = `${TAPLIST_IO_API_BASE}/venues/${encodeURIComponent(venue)}/taps`;
  let response: Pick<Response, "ok" | "status" | "json">;
  try {
    response = await fetcher(url, {
      headers: {
        Authorization: `token ${apiToken}`,
        Accept: "application/json"
      },
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS)
    });
  } catch {
    throw new TaplistIoError("Could not reach Taplist.io", 502);
  }
  if (response.status === 429) {
    throw new TaplistIoError("Taplist.io rate limit reached. Try again in a few minutes.", 429);
  }
  if (response.status === 401 || response.status === 403) {
    throw new TaplistIoError("Taplist.io rejected the API token. Check TAPLIST_IO_API_TOKEN.", 502);
  }
  if (response.status === 404) {
    throw new TaplistIoError("Taplist.io venue not found. Check TAPLIST_IO_VENUE.", 502);
  }
  if (!response.ok) {
    throw new TaplistIoError("Could not read taps from Taplist.io", 502);
  }
  const payload = await response.json() as unknown;
  if (!Array.isArray(payload)) {
    throw new TaplistIoError("Unexpected response from Taplist.io", 502);
  }
  return payload as TaplistIoTap[];
}

/**
 * Upsert one Taplist.io tap by tap_number while preserving row id, Keeper notes,
 * and an existing local image when the tap is still pouring the same beer.
 */
export function upsertMappedTap(mapped: MappedTapRow): { action: "inserted" | "updated"; id: number } {
  const existing = db
    .prepare("SELECT * FROM taps WHERE tap_number = ?")
    .get(mapped.tap_number) as Record<string, unknown> | undefined;

  if (existing) {
    const sameBeer =
      Boolean(mapped.brewery_batch) &&
      text(existing.brewery_batch).toLowerCase() === mapped.brewery_batch.toLowerCase();
    const existingImg = text(existing.image_url);
    const nextImageUrl =
      sameBeer && isLocalImagePath(existingImg)
        ? existingImg
        : mapped.image_url;
    const nextFlavors = sameBeer ? (typeof existing.flavors === "string" ? existing.flavors : "[]") : "[]";
    const nextBaseIngredient = sameBeer ? text(existing.base_ingredient) : "";

    db.prepare(`
      UPDATE taps
      SET keg_size_l = ?, remaining_l = ?, source_type = ?, brewery_batch = ?,
          style = ?, abv = ?, ibu = ?, tapped_date = ?, maker = ?,
          tasting_notes = ?, tags = ?, flavors = ?, base_ingredient = ?,
          image_url = ?, updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `).run(
      mapped.keg_size_l,
      mapped.remaining_l,
      mapped.source_type,
      mapped.brewery_batch,
      mapped.style,
      mapped.abv,
      mapped.ibu,
      mapped.tapped_date,
      mapped.maker,
      mapped.tasting_notes,
      mapped.tags,
      nextFlavors,
      nextBaseIngredient,
      nextImageUrl,
      existing.id
    );
    return { action: "updated", id: Number(existing.id) };
  }

  const result = db.prepare(`
    INSERT INTO taps (
      tap_number, keg_size_l, remaining_l, source_type, brewery_batch,
      style, abv, ibu, tapped_date, maker, tasting_notes, tags, image_url
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    mapped.tap_number,
    mapped.keg_size_l,
    mapped.remaining_l,
    mapped.source_type,
    mapped.brewery_batch,
    mapped.style,
    mapped.abv,
    mapped.ibu,
    mapped.tapped_date,
    mapped.maker,
    mapped.tasting_notes,
    mapped.tags,
    mapped.image_url
  );
  return { action: "inserted", id: Number(result.lastInsertRowid) };
}

function recentlySynced(): boolean {
  const last = Date.parse(taplistIoLastSync() ?? "");
  return Number.isFinite(last) && Date.now() - last < TAPLIST_IO_SYNC_TTL_MS;
}

let inFlightSync: Promise<TaplistIoSyncResult> | null = null;

export async function syncTapsFromTaplistIo(options: {
  force?: boolean;
  fetcher?: FetchLike;
  localize?: (url?: string | null) => Promise<string | null>;
} = {}): Promise<TaplistIoSyncResult> {
  const lastSync = taplistIoLastSync();
  if (!isTaplistIoConfigured()) {
    return { configured: false, skipped: true, inserted: 0, updated: 0, cleared: 0, lastSync };
  }
  if (!options.force && recentlySynced()) {
    return { configured: true, skipped: true, inserted: 0, updated: 0, cleared: 0, lastSync };
  }
  if (inFlightSync && !options.fetcher) {
    return inFlightSync;
  }

  const run = (async (): Promise<TaplistIoSyncResult> => {
    const localize = options.localize ?? localizeImage;
    const rawTaps = await fetchTaplistIoTaps(options.fetcher);
    const mappedTaps = rawTaps
      .map(mapTaplistIoTap)
      .filter((t): t is MappedTapRow => t !== null);

    // Localize remote Taplist.io images before writing to SQLite.
    for (const tap of mappedTaps) {
      if (!tap.image_url) continue;
      const existing = db
        .prepare("SELECT brewery_batch, image_url FROM taps WHERE tap_number = ?")
        .get(tap.tap_number) as { brewery_batch?: string; image_url?: string } | undefined;
      const sameBeer =
        Boolean(tap.brewery_batch) &&
        text(existing?.brewery_batch).toLowerCase() === tap.brewery_batch.toLowerCase();
      if (sameBeer && isLocalImagePath(text(existing?.image_url))) {
        tap.image_url = text(existing?.image_url);
        continue;
      }
      const localized = await localize(tap.image_url).catch(() => null);
      tap.image_url = localized ?? "";
    }

    let inserted = 0;
    let updated = 0;
    let cleared = 0;
    const syncedNumbers = new Set<number>();

    const applyAll = db.transaction(() => {
      for (const tap of mappedTaps) {
        syncedNumbers.add(tap.tap_number);
        const res = upsertMappedTap(tap);
        if (res.action === "inserted") inserted += 1;
        else updated += 1;
      }

      // Clear stale taps that are no longer in Taplist.io's lineup without deleting rows.
      const existingRows = db
        .prepare("SELECT id, tap_number, brewery_batch, remaining_l FROM taps")
        .all() as Array<{ id: number; tap_number: number; brewery_batch: string; remaining_l: number }>;
      for (const row of existingRows) {
        if (syncedNumbers.has(Number(row.tap_number))) continue;
        if (!text(row.brewery_batch) && Number(row.remaining_l) === 0) continue;
        db.prepare(`
          UPDATE taps
          SET brewery_batch = '', remaining_l = 0, style = '', abv = 0, ibu = 0,
              tapped_date = NULL, maker = '', tasting_notes = '', tags = '[]',
              flavors = '[]', base_ingredient = '', image_url = '',
              source_type = 'Commercial', updated_at = CURRENT_TIMESTAMP
          WHERE id = ?
        `).run(row.id);
        cleared += 1;
      }
    });
    applyAll();

    const syncedAt = new Date().toISOString();
    setSetting("taplistIoLastSync", syncedAt);
    return { configured: true, skipped: false, inserted, updated, cleared, lastSync: syncedAt };
  })();

  if (!options.fetcher) {
    inFlightSync = run.finally(() => {
      inFlightSync = null;
    });
    return inFlightSync;
  }
  return run;
}
