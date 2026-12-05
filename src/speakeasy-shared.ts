export const TAB_KEYS = [
  "overview", "cocktails", "cellar", "brewery", "patrons", "staff", "gallery", "events", "tipjar", "merch", "whatsnext"
] as const;
export type TabKey = (typeof TAB_KEYS)[number];
export type EnabledTabs = Record<TabKey, 0 | 1>;

export const DEFAULT_ENABLED_TABS: EnabledTabs = {
  overview: 1, cocktails: 1, cellar: 1, brewery: 1, patrons: 1, staff: 1, gallery: 1,
  events: 1, tipjar: 1, merch: 0, whatsnext: 1
};

export const DEFAULT_ENABLED_TABS_JSON = '{"overview":1,"cocktails":1,"cellar":1,"brewery":1,"patrons":1,"staff":1,"gallery":1,"events":1,"tipjar":1,"merch":0,"whatsnext":1}';

/** The order tabs appear in the sidebar until the keeper rearranges them. */
export const DEFAULT_TAB_ORDER: TabKey[] = [...TAB_KEYS];

export const DEFAULT_TAB_ORDER_JSON = JSON.stringify(DEFAULT_TAB_ORDER);

/**
 * Reads a saved tab order, dropping anything unrecognized and appending known keys the
 * stored order is missing. That keeps saved orders working when a release adds a tab.
 */
export function parseTabOrder(raw?: string): TabKey[] {
  const known = new Set<string>(TAB_KEYS);
  const seen = new Set<TabKey>();
  const order: TabKey[] = [];

  if (typeof raw === "string" && raw.trim()) {
    let parsed: unknown;
    try {
      parsed = JSON.parse(raw);
    } catch {
      parsed = null;
    }
    if (Array.isArray(parsed)) {
      for (const entry of parsed) {
        if (typeof entry !== "string" || !known.has(entry)) continue;
        const key = entry as TabKey;
        if (seen.has(key)) continue;
        seen.add(key);
        order.push(key);
      }
    }
  }

  for (const key of TAB_KEYS) {
    if (!seen.has(key)) order.push(key);
  }
  return order;
}

export function serializeTabOrder(order: TabKey[]): string {
  return JSON.stringify(parseTabOrder(JSON.stringify(order)));
}

export const DEFAULT_BAR_LOCATION_TEXT = "Located in 19605";
export const DEFAULT_HOUSE_TIP_BLURB = "Drinks are always on the house at The Smoky Barrel Bar! Tips go directly toward party supplies, fresh kegs, and our annual holiday bashes.";
export const AI_UNAVAILABLE_NOTICE = "Sorry. Due to Roo's vet bills, We can't afford all of the AI needed for this feature right now.";

/**
 * Server per-provider LLM fetch timeout for vision, import, and a hung upstream.
 * Mixologist uses a shorter per-try budget so failover can happen before the kiosk gives up.
 */
export const AI_TIMEOUT_MS = 45_000;

/**
 * Mixologist-only per-provider timeout. A hung Flash call fails over instead of
 * burning the full 45s × 3 chain while the guest spinner is up.
 */
export const AI_MIXOLOGIST_PROVIDER_TIMEOUT_MS = 20_000;

/**
 * Client-side mixologist round-trip budget.
 * Derived from AI_TIMEOUT_MS so the kiosk cannot abort earlier than one full
 * server provider attempt (45s + buffer). Also covers two mixologist provider
 * tries (AI_MIXOLOGIST_PROVIDER_TIMEOUT_MS × 2) plus slack.
 */
export const AI_MIXOLOGIST_TIMEOUT_MS = AI_TIMEOUT_MS + 5_000;

/**
 * Mixologist error copy: a completed HTTP error (502/504 body) wins over the
 * vet-bills notice, even if the AbortController also fired in a race.
 * The notice is only for a true client abort/timeout with no server body.
 */
export function mixologistFailureMessage(error: unknown, clientTimedOut: boolean): string {
  if (error instanceof Error && error.name !== "AbortError" && error.message.trim()) {
    return error.message;
  }
  if (clientTimedOut) return AI_UNAVAILABLE_NOTICE;
  if (error instanceof Error && error.message.trim()) return error.message;
  return "The AI service could not generate a recipe.";
}

/** Copy that cycles while the mixologist request is in flight, so a 50s wait is not a frozen button. */
export const MIXOLOGIST_LOADING_STEPS = [
  { title: "Checking the shelf…", detail: "Seeing which bottles are actually on hand." },
  { title: "The mixologist is measuring…", detail: "Balancing your inventory, flavors, and request." }
] as const;

export const MIXOLOGIST_LOADING_STEP_MS = 8_000;

export function mixologistLoadingStep(elapsedMs: number): { title: string; detail: string } {
  const safe = Number.isFinite(elapsedMs) && elapsedMs > 0 ? elapsedMs : 0;
  const index = Math.floor(safe / MIXOLOGIST_LOADING_STEP_MS) % MIXOLOGIST_LOADING_STEPS.length;
  return MIXOLOGIST_LOADING_STEPS[index] ?? MIXOLOGIST_LOADING_STEPS[0];
}

export const BLOCKED_RIBBON_LABEL = "Not for bar patrons";
export const TOP_PATRON_BANNER = "\u{1F451} #1 Bar Legend & Top Supporter";

/** The vault day rolls at 4:00 AM, so a 2 AM nightcap still counts as the night before. */
export const VAULT_DAY_ROLL_HOUR = 4;

export const LEADERBOARD_SIZE = 15;
export const MESSAGE_ALERT_DELAY_MS = 5 * 60_000;
export const KIOSK_IDLE_MS = 3 * 60_000;

export const MAX_PATRON_NAME = 60;
export const MAX_PATRON_NICKNAME = 40;
export const MAX_MESSAGE_BODY = 2000;
export const MAX_CONTACT_INFO = 200;
export const MAX_RSVP_PARTY_SIZE = 50;
export const RSVP_STATUSES = ["going", "maybe", "declined"] as const;
export type RsvpStatus = (typeof RSVP_STATUSES)[number];
export const RSVP_SOURCES = ["website", "facebook", "text", "phone", "other"] as const;
export type RsvpSource = (typeof RSVP_SOURCES)[number];
export const MAX_STAFF_NAME = 80;
export const MAX_STAFF_ROLE = 60;
export const MAX_STAFF_BIO = 600;
export const MAX_GALLERY_CAPTION = 280;
export const MAX_GALLERY_ALBUM_NAME = 80;
export const GENERAL_GALLERY_ALBUM_NAME = "General";

const GALLERY_BYTES_PER_MB = 1024 * 1024;

/**
 * Guests keep the conservative upload ceiling. Larger phone/4K videos require
 * Keeper Mode, which streams to disk under a separate, configurable limit.
 */
export const GUEST_GALLERY_MAX_BYTES = 150 * GALLERY_BYTES_PER_MB;

/**
 * Photos are always capped at the Guest ceiling for everyone — the larger Keeper
 * limit is for videos only. Kept as a named alias so intent is explicit at call sites.
 */
export const GALLERY_IMAGE_MAX_BYTES = GUEST_GALLERY_MAX_BYTES;

/**
 * Back-compat alias. Existing callers and tests use MAX_GALLERY_BYTES to mean the
 * Guest gallery ceiling, so keep the name pointing at the Guest limit.
 */
export const MAX_GALLERY_BYTES = GUEST_GALLERY_MAX_BYTES;

/** Keeper default upload ceiling (~1 GiB) — generous for a modern phone / 4K clip. */
export const KEEPER_GALLERY_DEFAULT_MAX_MB = 1024;

/** Absolute safety ceiling; a misconfigured env value can never exceed this. */
export const KEEPER_GALLERY_HARD_CAP_MB = 8192;

/** Env var the NAS owner can tune to raise/lower the Keeper video ceiling. */
export const KEEPER_GALLERY_MAX_VIDEO_MB_ENV = "KEEPER_GALLERY_MAX_VIDEO_MB";

const GUEST_GALLERY_FLOOR_MB = Math.floor(GUEST_GALLERY_MAX_BYTES / GALLERY_BYTES_PER_MB);

/**
 * Resolve the Keeper upload ceiling (bytes) from a raw env string in MB.
 *
 * Malformed, negative, zero, NaN, or overflow values fall back to the default,
 * and the result is clamped to at least the Guest limit and at most the hard cap.
 * A bad configuration therefore can neither disable protection nor grant an
 * absurd ceiling, and Guests can never inherit a Keeper-only raise.
 */
export function resolveKeeperGalleryMaxBytes(rawEnvMb: string | undefined | null): number {
  const fallback = KEEPER_GALLERY_DEFAULT_MAX_MB * GALLERY_BYTES_PER_MB;
  const trimmed = String(rawEnvMb ?? "").trim();
  if (!trimmed) return fallback;
  const parsed = Number(trimmed);
  if (!Number.isFinite(parsed) || parsed <= 0) return fallback;
  const mb = Math.floor(parsed);
  if (mb <= 0) return fallback;
  const clampedMb = Math.min(Math.max(mb, GUEST_GALLERY_FLOOR_MB), KEEPER_GALLERY_HARD_CAP_MB);
  return clampedMb * GALLERY_BYTES_PER_MB;
}

/** Human size for limit copy: whole MB under 1 GB, otherwise trimmed GB. */
export function formatGalleryLimit(bytes: number): string {
  const mb = bytes / GALLERY_BYTES_PER_MB;
  if (mb < 1024) return `${Math.round(mb)} MB`;
  const gb = mb / 1024;
  return `${Number.isInteger(gb) ? gb : Number(gb.toFixed(1))} GB`;
}

/**
 * Human-readable oversize copy that never leaks raw multipart/Fastify error text.
 * Photos are capped at the same limit for Guests and Keepers; only videos get the
 * larger, Keeper-only ceiling.
 */
export function galleryOversizeMessage(opts: {
  ceilingBytes: number;
  isKeeper: boolean;
  mediaType?: GalleryMediaType;
}): string {
  const limit = formatGalleryLimit(opts.ceilingBytes);
  if (opts.mediaType === "image") {
    return `That photo is larger than the ${limit} photo limit.`;
  }
  return opts.isKeeper
    ? `That video is larger than the Keeper upload limit (${limit}).`
    : `That file is larger than the ${limit} guest upload limit. Ask a Keeper to add larger videos.`;
}

export const STAFF_ROLE_SUGGESTIONS = [
  "Head Mixologist", "Chief Welcome Officer", "Cellar Security", "Brewmaster",
  "Keeper of the House", "Resident Taster", "Head of Snacks"
] as const;

export type Patron = {
  id: number;
  name: string;
  nickname: string;
  visit_count: number;
  notes: string;
  created_at: string;
  updated_at: string;
  /** ISO UTC timestamp of the newest recorded check-in; Keeper list only. */
  last_check_in_at?: string | null;
};

export type PatronVisit = {
  id: number;
  patron_id: number;
  checked_in_at: string;
};

export type PatronCheckInResult =
  | {
      ok: true;
      patron: Patron;
      visit: PatronVisit;
      notice: string;
    }
  | {
      ok: false;
      needs_confirmation: true;
      previous_check_in_at: string;
      patron: Patron;
      notice: string;
    };

export type PatronVisitHistory = {
  patron: Patron;
  visits: PatronVisit[];
  /** visit_count minus dated rows — pre-history loyalty, never invented as dated rows. */
  legacy_visit_count: number;
};

export type PatronDailyVisitLog = {
  vault_day: string;
  visits: Array<PatronVisit & { name: string; nickname: string }>;
  check_in_count: number;
  unique_visitor_count: number;
};

export type GuestMessage = {
  id: number;
  sender_name: string;
  contact_info: string;
  body: string;
  is_read: 0 | 1;
  discord_notified: 0 | 1;
  created_at: string;
};

export type HouseEvent = {
  id: number;
  title: string;
  event_date: string;
  description: string;
  image_url: string;
  /** 0–100 focal X for cover framing; defaults to 50 for legacy rows. */
  image_focal_x: number;
  /** 0–100 focal Y for cover framing; defaults to 50 for legacy rows. */
  image_focal_y: number;
  /** 1–3 zoom scale; defaults to 1 for legacy rows. */
  image_zoom: number;
  is_published: 0 | 1;
  created_at: string;
};

export type EventSubscriber = {
  id: number;
  name: string;
  contact_info: string;
  notes: string;
  created_at: string;
};

export type EventRsvp = {
  id: number;
  event_id: number;
  name: string;
  contact_info: string;
  status: RsvpStatus;
  party_size: number;
  notes: string;
  source: RsvpSource;
  created_at: string;
  updated_at: string;
};

export type EventRsvpSummary = {
  going: number;
  maybe: number;
  declined: number;
  expected_guests: number;
};

export type MerchItem = {
  id: number;
  name: string;
  description: string;
  suggested_donation: string;
  image_url: string;
  image_url_2: string;
  is_available: 0 | 1;
  created_at: string;
};

export type StaffMember = {
  id: number;
  name: string;
  role: string;
  bio: string;
  image_url: string;
  display_order: number;
  created_at: string;
};

export type GalleryMediaType = "image" | "video";

export type GalleryAlbum = {
  id: number;
  name: string;
  is_default: 0 | 1;
  event_id: number | null;
  created_at: string;
  updated_at: string;
  media_count: number;
  cover_url: string | null;
};

export type GalleryMedia = {
  id: number;
  filename: string;
  media_type: GalleryMediaType;
  caption: string;
  uploaded_by: string;
  album_id: number;
  created_at: string;
  url: string;
  download_url: string;
  /** Lightweight poster for video tiles/covers; null when missing or generation failed. */
  poster_url?: string | null;
};

export type DailyVoteResult = {
  ok: boolean;
  already_voted: boolean;
  vote_date: string;
  notice: string;
  up: number;
  down: number;
  net: number;
};

export function parseEnabledTabs(raw: unknown): EnabledTabs {
  const tabs: EnabledTabs = { ...DEFAULT_ENABLED_TABS };
  if (typeof raw !== "string" || !raw.trim()) return tabs;
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return tabs;
  }
  if (!parsed || typeof parsed !== "object") return tabs;
  const record = parsed as Record<string, unknown>;
  for (const key of TAB_KEYS) {
    if (!(key in record)) continue;
    const value = record[key];
    tabs[key] = value === 1 || value === "1" || value === true ? 1 : 0;
  }
  return tabs;
}

export function serializeEnabledTabs(tabs: EnabledTabs): string {
  return JSON.stringify(Object.fromEntries(TAB_KEYS.map((key) => [key, tabs[key] ? 1 : 0])));
}

/**
 * Bar timezone for vault-day rollover and Keeper-facing check-in labels.
 * Independent of the NAS host clock / browser locale (Pennsylvania home bar).
 */
export const BAR_TIMEZONE = "America/New_York";

const VAULT_DAY_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

type ZonedParts = {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
};

function pad2(value: number): string {
  return String(value).padStart(2, "0");
}

/** Wall-clock parts of an instant in `timeZone` (hourCycle h23). */
export function zonedParts(instant: Date, timeZone = BAR_TIMEZONE): ZonedParts {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23"
  }).formatToParts(instant);
  const lookup = (type: Intl.DateTimeFormatPartTypes) =>
    Number(parts.find((part) => part.type === type)?.value ?? NaN);
  return {
    year: lookup("year"),
    month: lookup("month"),
    day: lookup("day"),
    hour: lookup("hour"),
    minute: lookup("minute"),
    second: lookup("second")
  };
}

/**
 * Convert a wall-clock civil time in `timeZone` to a UTC Date.
 * Two-pass correction handles DST spring-forward / fall-back boundaries.
 */
export function instantFromZonedParts(
  year: number,
  month: number,
  day: number,
  hour: number,
  minute = 0,
  second = 0,
  timeZone = BAR_TIMEZONE
): Date {
  const wanted = Date.UTC(year, month - 1, day, hour, minute, second);
  const guess = new Date(wanted);
  const asWall = zonedParts(guess, timeZone);
  const asIfUtc = Date.UTC(
    asWall.year, asWall.month - 1, asWall.day, asWall.hour, asWall.minute, asWall.second
  );
  let result = wanted - (asIfUtc - wanted);
  const check = zonedParts(new Date(result), timeZone);
  const checkUtc = Date.UTC(
    check.year, check.month - 1, check.day, check.hour, check.minute, check.second
  );
  if (checkUtc !== wanted) result += wanted - checkUtc;
  return new Date(result);
}

/** Civil YYYY-MM-DD in the bar timezone (not the host TZ). */
export function civilDateInBar(now: Date = new Date(), timeZone = BAR_TIMEZONE): string {
  const { year, month, day } = zonedParts(now, timeZone);
  return `${year}-${pad2(month)}-${pad2(day)}`;
}

/**
 * Date string for the current vault day in America/New_York.
 * Anything before 4:00 AM bar time still belongs to the previous civil day.
 */
export function vaultDayDate(now: Date = new Date(), timeZone = BAR_TIMEZONE): string {
  const parts = zonedParts(now, timeZone);
  let { year, month, day } = parts;
  if (parts.hour < VAULT_DAY_ROLL_HOUR) {
    const prev = new Date(Date.UTC(year, month - 1, day - 1));
    year = prev.getUTCFullYear();
    month = prev.getUTCMonth() + 1;
    day = prev.getUTCDate();
  }
  return `${year}-${pad2(month)}-${pad2(day)}`;
}

/** Parse a vault-day `YYYY-MM-DD` or return null when the string is not a calendar date. */
export function parseVaultDay(value: unknown): string | null {
  const raw = String(value ?? "").trim();
  const match = VAULT_DAY_RE.exec(raw);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  // UTC probe rejects impossible civil days without using the host timezone.
  const probe = new Date(Date.UTC(year, month - 1, day));
  if (
    probe.getUTCFullYear() !== year ||
    probe.getUTCMonth() !== month - 1 ||
    probe.getUTCDate() !== day
  ) {
    return null;
  }
  return `${match[1]}-${match[2]}-${match[3]}`;
}

/**
 * Half-open vault-day bounds in America/New_York: [4:00 AM that date, 4:00 AM next date).
 * DST makes some vault days 23h or 25h of real time; wall-clock still rolls at 4 AM.
 */
export function vaultDayBounds(vaultDay: string, timeZone = BAR_TIMEZONE): { start: Date; end: Date } {
  const parsed = parseVaultDay(vaultDay);
  if (!parsed) throw new Error(`Invalid vault day: ${vaultDay}`);
  const [year, month, day] = parsed.split("-").map(Number) as [number, number, number];
  const start = instantFromZonedParts(year, month, day, VAULT_DAY_ROLL_HOUR, 0, 0, timeZone);
  const next = new Date(Date.UTC(year, month - 1, day + 1));
  const end = instantFromZonedParts(
    next.getUTCFullYear(),
    next.getUTCMonth() + 1,
    next.getUTCDate(),
    VAULT_DAY_ROLL_HOUR,
    0,
    0,
    timeZone
  );
  return { start, end };
}

/**
 * Normalize SQLite `CURRENT_TIMESTAMP` (`YYYY-MM-DD HH:MM:SS` UTC) or ISO strings to a Date.
 */
export function parseUtcTimestamp(value: string): Date {
  const raw = String(value ?? "").trim();
  if (!raw) return new Date(NaN);
  if (raw.includes("T") || raw.endsWith("Z")) return new Date(raw);
  return new Date(`${raw.replace(" ", "T")}Z`);
}

/** Keeper-facing clock time in the bar timezone. */
export function formatBarTime(iso: string, timeZone = BAR_TIMEZONE): string {
  const date = parseUtcTimestamp(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat("en-US", {
    timeZone,
    hour: "numeric",
    minute: "2-digit"
  }).format(date);
}

/** Keeper-facing weekday + date + time in the bar timezone. */
export function formatBarDateTime(iso: string, timeZone = BAR_TIMEZONE): string {
  const date = parseUtcTimestamp(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat("en-US", {
    timeZone,
    weekday: "short",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit"
  }).format(date);
}

/** True when `iso` and `now` share the same America/New_York civil calendar day. */
export function isSameBarCalendarDay(
  iso: string,
  now: Date = new Date(),
  timeZone = BAR_TIMEZONE
): boolean {
  const date = parseUtcTimestamp(iso);
  if (Number.isNaN(date.getTime())) return false;
  return civilDateInBar(date, timeZone) === civilDateInBar(now, timeZone);
}

export function clipText(value: unknown, max: number): string {
  return String(value ?? "").trim().replace(/\s+/g, " ").slice(0, max);
}

export function clipBody(value: unknown, max: number): string {
  return String(value ?? "").trim().slice(0, max);
}

export function isBlocked(item: Record<string, unknown> | null | undefined): boolean {
  return Number(item?.blocked_from_ordering ?? 0) === 1;
}

export function patronRank(patrons: Patron[]): Patron[] {
  return [...patrons].sort((a, b) =>
    b.visit_count - a.visit_count || String(a.updated_at).localeCompare(String(b.updated_at))
  );
}

export type TipHandle = {
  id: string;
  label: string;
  /** Deep link opened when a guest taps the handle. */
  href: string;
  hint: string;
};

export function tipHandles(values: Record<string, string | undefined>): TipHandle[] {
  const handles: TipHandle[] = [];
  const venmo = clipText(values.tip_venmo, 60).replace(/^@/, "");
  const cashApp = clipText(values.tip_cashapp, 60).replace(/^\$/, "");
  const payPal = clipText(values.tip_paypal, 60).replace(/^@/, "");
  if (venmo) handles.push({ id: "venmo", label: "Venmo", href: `https://venmo.com/${venmo}`, hint: `@${venmo}` });
  if (cashApp) handles.push({ id: "cashapp", label: "Cash App", href: `https://cash.app/$${cashApp}`, hint: `$${cashApp}` });
  if (payPal) handles.push({ id: "paypal", label: "PayPal", href: `https://paypal.me/${payPal}`, hint: `@${payPal}` });
  return handles;
}

export function appleCashLink(phone: string, amountHint = ""): string {
  const digits = String(phone ?? "").replace(/[^\d+]/g, "");
  if (!digits) return "";
  const body = amountHint ? `?&body=${encodeURIComponent(amountHint)}` : "";
  return `sms:${digits}${body}`;
}

/** Keeper toggle for the guest Tips bartender card (`"1"` / `"0"` in settings). */
export function guestBartenderEnabled(settings: Record<string, string | undefined>): boolean {
  return settings.guest_bartender_enabled === "1";
}

/** Venmo / Cash App / PayPal handles for tonight's guest bartender (same deep-link rules as the house tip jar). */
export function guestBartenderHandles(settings: Record<string, string | undefined>): TipHandle[] {
  return tipHandles({
    tip_venmo: settings.guest_bartender_venmo,
    tip_cashapp: settings.guest_bartender_cashapp,
    tip_paypal: settings.guest_bartender_paypal
  });
}

/**
 * Guest Tips shows Cash App / Venmo / PayPal / Apple Cash for the guest bartender only when
 * Keeper enabled the card and at least one tip method is set. Disable or clearing handles hides them.
 */
export function guestBartenderTipsVisible(settings: Record<string, string | undefined>): boolean {
  if (!guestBartenderEnabled(settings)) return false;
  if (guestBartenderHandles(settings).length > 0) return true;
  return Boolean(appleCashLink(settings.guest_bartender_applecash ?? ""));
}
