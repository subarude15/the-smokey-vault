import Fastify, { FastifyReply, FastifyRequest } from "fastify";
import cors from "@fastify/cors";
import multipart from "@fastify/multipart";
import swagger from "@fastify/swagger";
import swaggerUi from "@fastify/swagger-ui";
import fastifyStatic from "@fastify/static";
import { createReadStream, existsSync, readFileSync, statSync } from "node:fs";
import { basename, dirname, extname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { createAdminToken, isAdmin as isAdminSession, pinAccepted, requireAdmin as requireAdminSession, resolveSessionSecret } from "./auth.js";
import { db, dbPath, createBackup, getSetting, setPin, setSetting, verifyPin } from "./db.js";
import { applyBrewImageOwnershipOnWrite, prepareBrewWrite, preparePackagedWrite, prepareSpiritWrite, spiritInventoryRowLooksLikeBeer } from "./catalog.js";
import { parseTapDestination, reassignTap } from "./tap-reassign.js";
import { canonicalGtin } from "./cola_client.js";
import { parseGeneratedRecipe, parseGeneratedRecipeSave, AiRecipeParseError, type GeneratedRecipe } from "./ai_recipe.js";
import { guestCocktailExpiresAt, listActiveCocktails, purgeExpiredCocktails, sqliteUtc } from "./cocktail_expiry.js";
import { buildShelf, generatedRecipeIncludesBottle, matchCocktail, mixologistRequiredBottleRetryPrompt, mixologistShelfSummary, requiredBottleFromRef, type RequiredBottleRef } from "./cocktails.js";
import { mixologistGenerateRequest, mixologistLlmPrompt, mixologistRefineRequest, mixologistRetryRequest, type MixologistPromptRecipe } from "./mixologist_prompt.js";
import { buildOverview } from "./overview.js";
import { buildRestockList, createWanted, deleteWanted, listRestockGot, listWanted, parseRestockThresholds, restockSummary, setRestockGot } from "./restock.js";
import { clipKeeperName, DEFAULT_KEEPER_NAME, MAX_KEEPER_NAME } from "./shared-types.js";
import {
  HOMEPAGE_MESSAGE_ENABLED_KEY,
  HOMEPAGE_MESSAGE_KEY,
  normalizeHomepageMessageEnabled,
  sanitizeHomepageMessage
} from "./homepage-message.js";
import { listTonightPours, maybeInventoryPour } from "./pours.js";
import { fetchPublicHtml, metaContent, parseRecipeHtml, recipeTextForAi, RecipeImportError } from "./recipe_import.js";
import {
  enrichColaRecord,
  fetchColaQuota,
  rememberBeerFromHit,
  searchBottles,
  type BottleSearchHit
} from "./lookup.js";
import {
  identifyByBarcode
} from "./ingestion/bottle-orchestrator.js";
import {
  identifyFromLabelImageBuffer,
  validateVisionLabelText
} from "./scan_label_pipeline.js";
import {
  attachInventoryDisplayFlavors,
  attachInventoryDisplayImageUrl,
  buildBottleEnrichmentView,
  enrichmentJobCounts,
  maybeEnqueueMetadataEnrichment,
  maybeEnqueueTastingNotesEnrichment,
  maybeEnqueueImageEnrichment,
  previewEnrichmentBackfill,
  queueEnrichmentBackfill,
  previewLegacyBeerAudit,
  queueLegacyBeerAudit,
  queueItemEnrichment,
  normalizeItemEnrichmentJobTypes,
  normalizeItemEnrichmentQueueMode,
  rerunItemEnrichmentJob,
  verifyEnrichmentField,
  resolveEnrichmentConflict,
  queueCommercialTapEnrichment,
  buildCommercialTapEnrichmentView,
  startEnrichmentWorker,
  type EnrichmentBackfillJobType
} from "./ingestion/jobs/index.js";
import { isEnrichmentEntityType } from "./ingestion/jobs/types.js";
import { checkEnrichmentHealth } from "./ingestion/enrichment/health.js";
import {
  getGovernmentCatalogHealth,
  governmentCatalogHealthLogFields
} from "./ingestion/catalogs/government/status.js";
import { isImportKind, isMissReason, isReadyLookup, type ImportKind, type ImportRowStatus, type MissReason } from "./lookup-shared.js";
import { isColaConfigured } from "./cola_client.js";
import { readImportPayload } from "./import_batch.js";
import {
  applyLabelToImportRow,
  commitReadyImportRows,
  getImportQueueRow,
  importJobRunning,
  importQueueCounts,
  listImportQueue,
  MAX_IMPORT_ROWS,
  queueLookupResult,
  seedImportQueue,
  skipImportRow,
  startImportJob
} from "./import_queue.js";
import { buildAiFailoverChain } from "./ai_providers.js";
import {
  AiRequestError,
  callLlm as callLlmClient,
  describeAiRuntime,
  maskSecret,
  probeOllamaAiHealth,
  resolveAiConfig as resolveAiConfigFromEnv,
  type CallLlmOptions
} from "./ai_client.js";
import { recordUnlockFailure, recordUnlockSuccess, unlockWaitMs, type PinAttempts } from "./pin_guard.js";
import {
  addScanSessionExistingQuantity,
  saveScanSessionBottle,
  undoScanSessionMutation,
  type ScanSessionUndo
} from "./scan-session.js";
import { BrewfatherError, isBrewfatherConfigured, syncBrews } from "./brewfather.js";
import { TaplistIoError, isTaplistIoConfigured, syncTapsFromTaplistIo } from "./taplist_io.js";
import {
  createBrewRecipe,
  createBrewRecipeSchema,
  createBrewSession,
  createBrewSessionSchema,
  deleteBrewRecipe,
  getBrewRecipe,
  listBrewRecipes,
  listBrewSessions,
  updateBrewRecipe,
  updateBrewRecipeSchema
} from "./brew_sheets.js";
import {
  BREW_RECIPE_PARSE_MAX_TOKENS,
  BrewRecipeParseError,
  brewRecipeParseStatus,
  parseBrewRecipeAiText,
  parseBrewRecipeFromText
} from "./brew_recipe_parser.js";
import {
  BREW_SHEET_PDF_ERROR,
  brewSheetPdfFilename,
  claimBrewSheetTicket,
  isLoopbackAddress,
  redactBrewSheetSecrets,
  renderBrewSheetPdf
} from "./brew_sheet_pdf.js";
import { canonicalizeLocalImageUrl, imagesDir, isLocalImagePath, localizeImage, saveImageBuffer } from "./images.js";

import {
  acceptLocalizedCocktailImage,
  backfillMissingCocktailImages,
  enrichImportedRecipeImage,
  findCocktailImage,
  loadCocktailImageRow,
  previewCocktailImages,
  resolveCocktailImageSelection
} from "./cocktail_image.js";
import { getBuildInfo } from "./build-info.js";
import { createReview, deleteReview, listReviews, REVIEW_TABLES } from "./reviews.js";
import { addNextRequest, deleteNextRequest, listNextBoards, voteNextRequest } from "./requests.js";
import { castVote, getVoteTally, summarizeVotes, voteTallies, VOTE_TABLES } from "./votes.js";
import {
  AI_MIXOLOGIST_PROVIDER_TIMEOUT_MS, AI_TIMEOUT_MS,
  GUEST_GALLERY_MAX_BYTES,
  KEEPER_GALLERY_MAX_VIDEO_MB_ENV, resolveKeeperGalleryMaxBytes,
  parseEnabledTabs, parseTabOrder, serializeEnabledTabs
} from "./speakeasy-shared.js";
import {
  createGalleryAlbum,
  deleteGalleryAlbum,
  deleteGalleryMedia,
  galleryFilePath,
  GALLERY_CONTENT_TYPES,
  GalleryError,
  getGalleryAlbum,
  listGallery,
  listGalleryAlbums,
  moveGalleryMedia,
  renameGalleryAlbum,
  saveGalleryUploadFromStream,
  backfillMissingGalleryPosters
} from "./gallery.js";
import {
  addGalleryComment,
  castGalleryVote,
  deleteGalleryComment,
  deriveGalleryVoterKey,
  getGallerySocial,
  GallerySocialError
} from "./gallery-social.js";
import { createStaff, deleteStaff, listStaff, moveStaff, StaffError, updateStaff } from "./staff.js";
import {
  adjustPatronVisits, castDailyVote, checkInPatron, createEvent, createEventSubscriber, createMerch,
  createPatron, dailyVoteTallies, deleteEvent, deleteEventSubscriber, deleteMerch, deleteMessage,
  deletePatron, deletePatronVisit, getEvent, getMerch, getPatronVisitHistory, listEvents, listEventSubscribers,
  listLeaderboard, listMerch, listMessages, listPatronsForKeeper, listVisitsForVaultDay,
  markMessageRead, SpeakeasyError, unreadMessageCount, updateEvent, updateMerch, updatePatron
} from "./speakeasy.js";
import {
  createEventRsvp, deleteEventRsvp, eventRsvpPayload, updateEventRsvp
} from "./event-rsvps.js";
import { notifyOwnersOfWebsiteRsvp } from "./rsvp-notification.js";
import { DISCORD_ALERT_INTERVAL_MS, flushDiscordAlerts } from "./discord.js";
import { acceptGuestMessage, relevantPageUrl, vaultLinkFromRequest } from "./message-notification.js";
import { deleteInventoryItemSafely, isInventoryTable } from "./inventory-delete.js";
import { previewInventoryCleanup } from "./inventory-cleanup-preview.js";
import { normalizeRecountTables, previewShelfRecount, zeroShelfCountsForRecount } from "./inventory-recount.js";
import { serializeEnrichmentViewForCaller, serializeInventoryItemForCaller, serializeOverviewForCaller } from "./guest-inventory-response.js";

/**
 * Behind a reverse proxy every request otherwise arrives from the proxy's address, which
 * would collapse all visitors into one throttle bucket and let a stranger's guessing spree
 * slow the keeper down. Only enable where a proxy actually sets X-Forwarded-For, since
 * trusting that header when directly exposed lets a client invent its own address.
 */
const trustProxy = /^(1|true|yes)$/i.test(process.env.TRUST_PROXY?.trim() ?? "");
const app = Fastify({
  logger: {
    redact: {
      paths: ["req.url"],
      censor(value) {
        return typeof value === "string" ? redactBrewSheetSecrets(value) : value;
      }
    }
  },
  bodyLimit: 15 * 1024 * 1024,
  trustProxy
});
const resolvedSecret = resolveSessionSecret(process.env.SESSION_SECRET, getSetting("sessionSecret"));
if (resolvedSecret.persist) setSetting("sessionSecret", resolvedSecret.secret);
const secret = resolvedSecret.secret;
const tables = new Set(["spirits", "taps", "brews", "packaged_beer", "wines"]);
const publicTables = new Set([...tables, "cocktails"]);
const tableFields: Record<string, string[]> = {
  spirits: ["name","brand","category","sub_category","abv","volume_ml","fill_level","purchase_date","opened_date","shelf_location","upc","notes","image_url","stock_count","tasting_notes","flavors","tags","base_ingredient","blocked_from_ordering"],
  taps: ["tap_number","keg_size_l","source_type","brewery_batch","style","abv","ibu","tapped_date","remaining_l","maker","notes","image_url","tasting_notes","flavors","tags","base_ingredient"],
  brews: ["batch_name","style","brew_date","target_og","target_fg","measured_og","measured_fg","calculated_abv","schedule","status","notes","maker","image_url","tasting_notes","flavors","tags","base_ingredient","hops","brewfather_id","display_name","guest_description","keeper_owns_image"],
  packaged_beer: ["brewery","name","style","count","pack_date","abv","upc","image_url","notes","tasting_notes","flavors","tags","base_ingredient","vessel"],
  wines: ["producer","name","varietal","vintage","type","style","region","sweetness","body","bottle_count","drink_by_date","pairings","notes","upc","image_url","tasting_notes","flavors","tags","base_ingredient","blocked_from_ordering"]
};

await app.register(cors, { origin: true });
await app.register(multipart, { limits: { fileSize: 10 * 1024 * 1024 } });
await app.register(swagger, {
  openapi: {
    info: { title: "The Smokey Vault API", version: "1.0.0", description: "Self-hosted bar, cellar, brewery, and cocktail inventory." },
    components: { securitySchemes: { bearerAuth: { type: "http", scheme: "bearer" } } }
  }
});
await app.register(swaggerUi, { routePrefix: "/api/docs" });


/** Best-effort app origin for same-origin local-media URL checks. */
function requestAppOrigin(request: {
  protocol?: string;
  headers: Record<string, string | string[] | undefined>;
}): string | null {
  const originHeader = request.headers.origin;
  if (typeof originHeader === "string" && originHeader.trim()) return originHeader.trim();
  const hostRaw = request.headers["x-forwarded-host"] ?? request.headers.host;
  const host = Array.isArray(hostRaw) ? hostRaw[0] : hostRaw;
  if (!host || !String(host).trim()) return null;
  const protoRaw = request.headers["x-forwarded-proto"];
  const proto =
    (Array.isArray(protoRaw) ? protoRaw[0] : protoRaw)?.split(",")[0]?.trim() ||
    request.protocol ||
    "http";
  return `${proto}://${String(host).split(",")[0].trim()}`;
}

function token(exp = Date.now() + 15 * 60_000) {
  return createAdminToken(secret, exp);
}

function isAdmin(header?: string) {
  return isAdminSession(header, secret);
}

function requireAdmin(
  request: { headers: { authorization?: string } },
  reply: { code: (n: number) => { send: (v: unknown) => unknown } }
) {
  return requireAdminSession(request, reply, secret);
}

function keeperName() {
  return clipKeeperName(getSetting("keeperName") || DEFAULT_KEEPER_NAME);
}

function currentShelf() {
  const spirits = db.prepare("SELECT name,brand,category,sub_category,fill_level,stock_count,blocked_from_ordering FROM spirits").all() as Array<Record<string, unknown>>;
  const wines = db.prepare("SELECT name,producer,type,style,varietal,bottle_count,blocked_from_ordering FROM wines").all() as Array<Record<string, unknown>>;
  const packaged = db.prepare("SELECT name,brewery,style,count FROM packaged_beer").all() as Array<Record<string, unknown>>;
  const taps = db.prepare("SELECT brewery_batch,maker,style,keg_size_l,remaining_l FROM taps").all() as Array<Record<string, unknown>>;
  return buildShelf(spirits, wines, packaged, taps);
}

app.get("/api/health", { schema: { tags: ["System"], summary: "Health check" } }, async () => ({ ok: true, version: "1.0.0" }));

/** Settings a guest device is allowed to read without unlocking admin mode. */
const PUBLIC_SETTING_KEYS = [
  "enabled_tabs", "tab_order", "bar_location_text", "house_tip_blurb", "guest_bartender_enabled", "facebook_group_url",
  "tip_venmo", "tip_cashapp", "tip_paypal",
  "guest_bartender_name", "guest_bartender_bio", "guest_bartender_photo", "guest_bartender_applecash",
  "guest_bartender_venmo", "guest_bartender_cashapp", "guest_bartender_paypal",
  "homepage_message", "homepage_message_enabled"
] as const;

function publicSettings() {
  return Object.fromEntries(PUBLIC_SETTING_KEYS.map((key) => [key, getSetting(key) ?? ""]));
}

/**
 * The "default PIN" hint helps a first launch on a home network, but on a public host it is
 * an unauthenticated endpoint volunteering that the admin PIN was never changed. Opt in
 * explicitly rather than guessing from the request address, which a reverse proxy rewrites.
 */
const showPinHint = /^(1|true|yes)$/i.test(process.env.SHOW_PIN_HINT?.trim() ?? "");

app.get("/api/house", { schema: { tags: ["System"], summary: "Public house name, unlock hint, and guest-safe settings" } }, async () => {
  const ai = resolveAiConfig();
  return {
    keeperName: keeperName(),
    defaultPinHint: showPinHint && verifyPin(process.env.DEFAULT_PIN ?? "1234"),
    brewfatherConfigured: isBrewfatherConfigured(),
    taplistIoConfigured: isTaplistIoConfigured(),
    colaConfigured: isColaConfigured(),
    aiConfigured: ai.provider === "ollama" || Boolean(ai.key),
    ...publicSettings(),
    enabledTabs: parseEnabledTabs(getSetting("enabled_tabs"))
  };
});

/** Failed unlock attempts per client address. In memory on purpose: a restart is a reset. */
const pinAttempts = new Map<string, PinAttempts>();

app.post<{ Body: { pin?: string } }>("/api/auth/unlock", {
  schema: { tags: ["Auth"], summary: "Unlock admin mode", body: { type: "object", required: ["pin"], properties: { pin: { type: "string" } } } }
}, async (request, reply) => {
  const now = Date.now();
  const who = request.ip || "unknown";
  const wait = unlockWaitMs(pinAttempts, who, now);
  if (wait > 0) {
    const seconds = Math.ceil(wait / 1000);
    app.log.warn({ ip: who, seconds, fails: pinAttempts.get(who)?.fails }, "Throttled a PIN attempt");
    return reply.code(429).header("retry-after", String(seconds)).send({
      error: `Too many attempts. Try again in ${seconds}s.`,
      retryAfterSeconds: seconds
    });
  }
  if (!request.body.pin || !pinAccepted(request.body.pin)) {
    recordUnlockFailure(pinAttempts, who, now);
    app.log.warn({ ip: who, fails: pinAttempts.get(who)?.fails }, "Rejected a PIN attempt");
    return reply.code(401).send({ error: "Incorrect PIN" });
  }
  recordUnlockSuccess(pinAttempts, who, now);
  return { token: token(), expiresIn: 900 };
});

app.post<{ Body: { currentPin?: string; newPin?: string } }>("/api/auth/pin", async (request, reply) => {
  if (requireAdmin(request, reply)) return;
  const { currentPin, newPin } = request.body;
  if (!currentPin || !pinAccepted(currentPin)) return reply.code(403).send({ error: "Current PIN is incorrect" });
  if (!newPin || !/^\d{4,12}$/.test(newPin)) return reply.code(400).send({ error: "PIN must be 4–12 digits" });
  setPin(newPin);
  return { ok: true };
});


app.get("/api/admin/brewery/recipes", {
  schema: { tags: ["Brewery"], summary: "List keeper-only brew sheet recipes" }
}, async (request, reply) => {
  if (requireAdmin(request, reply)) return;
  return { recipes: listBrewRecipes() };
});

app.get<{ Params: { id: string } }>("/api/admin/brewery/recipes/:id", {
  schema: { tags: ["Brewery"], summary: "Get one keeper-only brew sheet recipe" }
}, async (request, reply) => {
  if (requireAdmin(request, reply)) return;
  const id = Number(request.params.id);
  if (!Number.isInteger(id) || id <= 0) return reply.code(400).send({ error: "Invalid recipe id" });
  const recipe = getBrewRecipe(id);
  if (!recipe) return reply.code(404).send({ error: "Recipe not found" });
  return { recipe, sessions: listBrewSessions(id) };
});

app.post("/api/admin/brewery/recipes", {
  schema: { tags: ["Brewery"], summary: "Create a keeper-only brew sheet recipe" }
}, async (request, reply) => {
  if (requireAdmin(request, reply)) return;
  const parsed = createBrewRecipeSchema.safeParse(request.body);
  if (!parsed.success) return reply.code(400).send({ error: "Invalid brew recipe", issues: parsed.error.issues });
  return reply.code(201).send({ recipe: createBrewRecipe(parsed.data) });
});

app.patch<{ Params: { id: string } }>("/api/admin/brewery/recipes/:id", {
  schema: { tags: ["Brewery"], summary: "Update a keeper-only brew sheet recipe" }
}, async (request, reply) => {
  if (requireAdmin(request, reply)) return;
  const id = Number(request.params.id);
  if (!Number.isInteger(id) || id <= 0) return reply.code(400).send({ error: "Invalid recipe id" });
  const parsed = updateBrewRecipeSchema.safeParse(request.body);
  if (!parsed.success) return reply.code(400).send({ error: "Invalid brew recipe", issues: parsed.error.issues });
  const recipe = updateBrewRecipe(id, parsed.data);
  if (!recipe) return reply.code(404).send({ error: "Recipe not found" });
  return { recipe };
});

app.delete<{ Params: { id: string } }>("/api/admin/brewery/recipes/:id", {
  schema: { tags: ["Brewery"], summary: "Delete a keeper-only brew sheet recipe" }
}, async (request, reply) => {
  if (requireAdmin(request, reply)) return;
  const id = Number(request.params.id);
  if (!Number.isInteger(id) || id <= 0) return reply.code(400).send({ error: "Invalid recipe id" });
  if (!deleteBrewRecipe(id)) return reply.code(404).send({ error: "Recipe not found" });
  return reply.code(204).send();
});

app.post<{ Params: { id: string } }>("/api/admin/brewery/recipes/:id/sessions", {
  schema: { tags: ["Brewery"], summary: "Start a numbered brew session from a keeper recipe" }
}, async (request, reply) => {
  if (requireAdmin(request, reply)) return;
  const id = Number(request.params.id);
  if (!Number.isInteger(id) || id <= 0) return reply.code(400).send({ error: "Invalid recipe id" });
  const parsed = createBrewSessionSchema.safeParse(request.body ?? {});
  if (!parsed.success) return reply.code(400).send({ error: "Invalid brew session", issues: parsed.error.issues });
  const session = createBrewSession(id, parsed.data);
  if (!session) return reply.code(404).send({ error: "Recipe not found" });
  return reply.code(201).send({ session });
});

app.get<{ Params: { id: string } }>("/api/admin/brewery/recipes/:id/pdf", {
  schema: { tags: ["Brewery"], summary: "Download a keeper-only brew sheet PDF" }
}, async (request, reply) => {
  if (requireAdmin(request, reply)) return;
  const id = Number(request.params.id);
  if (!Number.isInteger(id) || id <= 0) return reply.code(400).send({ error: "Invalid recipe id" });
  const saved = getBrewRecipe(id);
  if (!saved) return reply.code(404).send({ error: "Recipe not found" });
  try {
    const pdf = await renderBrewSheetPdf({ recipe: saved.recipe, name: saved.name });
    const filename = brewSheetPdfFilename(saved.name);
    return reply
      .type("application/pdf")
      .header("content-disposition", `attachment; filename="${filename}"`)
      .header("cache-control", "private, no-store")
      .send(pdf);
  } catch (error) {
    const detail = redactBrewSheetSecrets(error instanceof Error ? error.message : "unknown");
    request.log.error({ detail }, "Brew sheet PDF failed");
    return reply.code(503).send({ error: BREW_SHEET_PDF_ERROR });
  }
});

app.get<{ Params: { token: string } }>("/api/brew-sheet-render/:token", {
  logLevel: "silent",
  schema: { hide: true }
}, async (request, reply) => {
  if (!isLoopbackAddress(request.ip)) return reply.code(404).send({ error: "Not found" });
  const recipe = claimBrewSheetTicket(request.params.token);
  if (!recipe) return reply.code(404).send({ error: "Not found" });
  return { recipe };
});

app.post<{ Body: { text?: unknown } }>("/api/admin/brewery/parse-recipe", {
  schema: { tags: ["Brewery"], summary: "Parse pasted brewing instructions into a structured recipe without saving" }
}, async (request, reply) => {
  if (requireAdmin(request, reply)) return;
  const text = typeof request.body?.text === "string" ? request.body.text : "";
  try {
    const recipe = await parseBrewRecipeFromText(
      text,
      (prompt) => callLlm({
        prompt,
        timeoutMs: AI_TIMEOUT_MS,
        maxTokens: BREW_RECIPE_PARSE_MAX_TOKENS,
        validate: (raw) => {
          parseBrewRecipeAiText(raw);
        }
      })
    );
    return { recipe };
  } catch (error) {
    if (error instanceof BrewRecipeParseError) {
      return reply.code(brewRecipeParseStatus(error)).send({ error: error.message });
    }
    app.log.error(
      { status: error instanceof AiRequestError ? error.statusCode : undefined },
      "Brew recipe parse failed"
    );
    return reply.code(502).send({ error: "The AI could not parse this brewing recipe" });
  }
});

const BACKFILL_JOB_TYPES = new Set<EnrichmentBackfillJobType>(["metadata", "tasting_notes", "image"]);

function parseBackfillJobTypes(raw: unknown): EnrichmentBackfillJobType[] | undefined | null {
  if (raw === undefined || raw === null) return undefined;
  if (!Array.isArray(raw)) return null;
  const types: EnrichmentBackfillJobType[] = [];
  for (const value of raw) {
    if (typeof value !== "string" || !BACKFILL_JOB_TYPES.has(value as EnrichmentBackfillJobType)) return null;
    types.push(value as EnrichmentBackfillJobType);
  }
  return types.length ? types : null;
}

app.get<{ Querystring: { include_no_result?: string } }>("/api/admin/enrichment/backfill", {
  schema: { tags: ["Admin"], summary: "Preview missing enrichment jobs across shelf inventory (dry run)" }
}, async (request, reply) => {
  if (requireAdmin(request, reply)) return;
  const includeNoResult =
    request.query?.include_no_result === "1" || request.query?.include_no_result === "true";
  return previewEnrichmentBackfill({ includeNoResult });
});

app.get("/api/admin/enrichment/health", {
  schema: { tags: ["Admin"], summary: "Lightweight SearXNG and Ollama connectivity for enrichment" }
}, async (request, reply) => {
  if (requireAdmin(request, reply)) return;
  const enrichment = await checkEnrichmentHealth();
  const runtime = describeAiRuntime(process.env, {
    aiProvider: getSetting("aiProvider"),
    aiApiKey: getSetting("aiApiKey"),
    aiModel: getSetting("aiModel")
  });
  // Probe Ollama for the AI primary when configured — never call Gemini just for health.
  let aiOllama: Awaited<ReturnType<typeof probeOllamaAiHealth>> | null = null;
  if (runtime.primary.provider === "ollama") {
    aiOllama = await probeOllamaAiHealth({
      baseUrl: runtime.primary.baseUrl,
      model: runtime.primary.model
    });
  }
  return {
    ...enrichment,
    ai: {
      primary: runtime.primary,
      fallback: runtime.fallback,
      fallbackProviderEnv: runtime.fallbackProviderEnv,
      ollama: aiOllama
    }
  };
});

app.post<{ Body: { types?: string[]; includeNoResult?: boolean } }>("/api/admin/enrichment/backfill", {
  schema: { tags: ["Admin"], summary: "Queue missing enrichment jobs for eligible shelf bottles" }
}, async (request, reply) => {
  if (requireAdmin(request, reply)) return;
  const types = parseBackfillJobTypes(request.body?.types);
  if (types === null) {
    return reply.code(400).send({ error: "types must be metadata, tasting_notes, and/or image" });
  }
  const includeNoResult = request.body?.includeNoResult === true;
  return queueEnrichmentBackfill({
    ...(types?.length ? { types } : {}),
    includeNoResult
  });
});

app.get("/api/admin/enrichment/legacy-beer-audit", {
  schema: { tags: ["Admin"], summary: "Preview legacy packaged-beer audit candidates (dry run)" }
}, async (request, reply) => {
  if (requireAdmin(request, reply)) return;
  return previewLegacyBeerAudit();
});

app.post<{ Body: { limit?: number } }>("/api/admin/enrichment/legacy-beer-audit", {
  schema: { tags: ["Admin"], summary: "Queue legacy packaged-beer audit metadata retries" }
}, async (request, reply) => {
  if (requireAdmin(request, reply)) return;
  const limitRaw = request.body?.limit;
  const limit = limitRaw == null ? undefined : Number(limitRaw);
  if (limit != null && (!Number.isFinite(limit) || limit <= 0)) {
    return reply.code(400).send({ error: "limit must be a positive number" });
  }
  return queueLegacyBeerAudit(limit != null ? { limit } : undefined);
});


app.post<{ Body: { code?: string; kind?: string; quantity?: number; promptExisting?: boolean } }>("/api/admin/inventory/scan-session/save", {
  schema: { tags: ["Admin"], summary: "Identify and save a scanned bottle during a shelf scan session" }
}, async (request, reply) => {
  if (requireAdmin(request, reply)) return;
  const code = String(request.body?.code ?? "").trim();
  const kind = request.body?.kind;
  if (!code) return reply.code(400).send({ error: "code is required" });
  if (!kind || !isImportKind(kind)) {
    return reply.code(400).send({ error: "kind must be spirits, wines, beer, or mixers" });
  }
  const quantity = request.body?.quantity;
  if (quantity !== undefined && (!Number.isInteger(quantity) || quantity < 1 || quantity > 99)) {
    return reply.code(400).send({ error: "quantity must be an integer between 1 and 99" });
  }
  return saveScanSessionBottle({
    code,
    kind,
    quantity,
    promptExisting: Boolean(request.body?.promptExisting)
  });
});

app.post<{ Body: { table?: string; id?: number; quantity?: number; upc?: string } }>("/api/admin/inventory/scan-session/add-existing", {
  schema: { tags: ["Admin"], summary: "Add one or more bottles to an existing inventory row during a shelf scan session" }
}, async (request, reply) => {
  if (requireAdmin(request, reply)) return;
  const table = request.body?.table;
  const id = Number(request.body?.id);
  const quantity = request.body?.quantity ?? 1;
  if (table !== "spirits" && table !== "packaged_beer" && table !== "wines") {
    return reply.code(400).send({ error: "Unsupported inventory table" });
  }
  if (!Number.isInteger(id) || id <= 0) {
    return reply.code(400).send({ error: "Valid id is required" });
  }
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > 99) {
    return reply.code(400).send({ error: "quantity must be an integer between 1 and 99" });
  }
  return addScanSessionExistingQuantity({
    table,
    id,
    quantity,
    upc: typeof request.body?.upc === "string" ? request.body.upc : undefined
  });
});

app.post<{ Body: ScanSessionUndo }>("/api/admin/inventory/scan-session/undo", {
  schema: { tags: ["Admin"], summary: "Undo the immediately previous scan-session inventory mutation" }
}, async (request, reply) => {
  if (requireAdmin(request, reply)) return;
  const undo = request.body;
  if (!undo?.table || !undo.id || !undo.action || !undo.snapshot) {
    return reply.code(400).send({ error: "Invalid undo payload" });
  }
  if (!["spirits", "packaged_beer", "wines"].includes(undo.table)) {
    return reply.code(400).send({ error: "Unsupported inventory table" });
  }
  return undoScanSessionMutation(undo);
});

function withInventoryDisplayFields(
  table: string,
  row: Record<string, unknown>
): Record<string, unknown> {
  return attachInventoryDisplayFlavors(table, attachInventoryDisplayImageUrl(table, row));
}

app.get<{ Params: { table: string } }>("/api/inventory/:table", async (request, reply) => {
  if (!publicTables.has(request.params.table)) return reply.code(404).send({ error: "Unknown module" });
  const table = request.params.table;
  if (table === "taps" && isTaplistIoConfigured() && process.env.SMOKEY_TEST_NO_LISTEN !== "1") {
    void syncTapsFromTaplistIo({ force: false }).catch((error) => {
      app.log.warn({ error }, "Background Taplist.io tap sync failed");
    });
  }
  const admin = isAdmin(request.headers.authorization);
  const rows = (table === "cocktails"
    ? listActiveCocktails("id")
    : db.prepare(`SELECT * FROM ${table} ORDER BY ${table === "taps" ? "tap_number ASC" : "id DESC"}`).all()) as Array<Record<string, unknown>>;
  if (!VOTE_TABLES.has(table)) {
    return rows.map((row) =>
      serializeInventoryItemForCaller(table, withInventoryDisplayFields(table, row), { admin })
    );
  }
  const tallies = voteTallies(table);
  return rows.map((row) => {
    const tally = tallies[Number(row.id)] ?? summarizeVotes(0, 0);
    return serializeInventoryItemForCaller(
      table,
      withInventoryDisplayFields(table, {
        ...row,
        vote_up: tally.up,
        vote_down: tally.down,
        vote_net: tally.net,
        vote_total: tally.total,
        vote_score: tally.score
      }),
      { admin }
    );
  });
});

function enrichmentLogger() {
  return {
    info: (obj: Record<string, unknown>, msg: string) => app.log.info(obj, msg),
    warn: (obj: Record<string, unknown>, msg: string) => app.log.warn(obj, msg),
    error: (obj: Record<string, unknown>, msg: string) => app.log.error(obj, msg)
  };
}

function queueMetadataEnrichmentSafe(
  entityType: string,
  entityId: number,
  row: Record<string, unknown>
) {
  try {
    return maybeEnqueueMetadataEnrichment({
      entityType,
      entityId,
      row,
      logger: enrichmentLogger()
    });
  } catch (error) {
    app.log.error({ error, entityType, entityId }, "Failed to enqueue metadata enrichment");
    return { enqueued: false as const, reason: "enqueue_error" };
  }
}

function queueTastingNotesEnrichmentSafe(
  entityType: string,
  entityId: number,
  row: Record<string, unknown>
) {
  try {
    return maybeEnqueueTastingNotesEnrichment({
      entityType,
      entityId,
      row,
      logger: enrichmentLogger()
    });
  } catch (error) {
    app.log.error({ error, entityType, entityId }, "Failed to enqueue tasting-notes enrichment");
    return { enqueued: false as const, reason: "enqueue_error" };
  }
}

function queueImageEnrichmentSafe(
  entityType: string,
  entityId: number,
  row: Record<string, unknown>
) {
  try {
    return maybeEnqueueImageEnrichment({
      entityType,
      entityId,
      row,
      logger: enrichmentLogger()
    });
  } catch (error) {
    app.log.error({ error, entityType, entityId }, "Failed to enqueue image enrichment");
    return { enqueued: false as const, reason: "enqueue_error" };
  }
}

function queueBackgroundEnrichmentSafe(
  entityType: string,
  entityId: number,
  row: Record<string, unknown>
) {
  queueMetadataEnrichmentSafe(entityType, entityId, row);
  queueTastingNotesEnrichmentSafe(entityType, entityId, row);
  queueImageEnrichmentSafe(entityType, entityId, row);
}

app.post<{ Params: { table: string }; Body: Record<string, unknown> }>("/api/inventory/:table", async (request, reply) => {
  if (requireAdmin(request, reply)) return;
  const table = request.params.table;
  if (!tables.has(table)) return reply.code(404).send({ error: "Unknown module" });
  if (table === "spirits" && spiritInventoryRowLooksLikeBeer(request.body)) {
    return reply.code(400).send({ error: "Beer belongs in Packaged Beer, not Spirits & Mixers" });
  }
  if (table === "packaged_beer" && String(request.body.upc ?? "").trim()) {
    const upc = canonicalGtin(String(request.body.upc));
    if (!upc) return reply.code(400).send({ error: "Packaged beer UPC must be a valid GTIN" });
    request.body.upc = upc;
  }
  const body = table === "brews"
    ? prepareBrewWrite({ ...request.body })
    : table === "packaged_beer"
      ? preparePackagedWrite({ ...request.body })
      : table === "spirits"
        ? prepareSpiritWrite({ ...request.body })
        : { ...request.body };
  // Decide ownership from the Keeper-submitted URL before localization rewrites it.
  if (table === "brews") applyBrewImageOwnershipOnWrite(body);
  if (typeof body.image_url === "string" && body.image_url) {
    const canonical = canonicalizeLocalImageUrl(body.image_url, {
      origin: requestAppOrigin(request)
    });
    if (canonical) {
      body.image_url = canonical;
    } else if (!isLocalImagePath(body.image_url)) {
      body.image_url = await localizeImage(body.image_url) ?? body.image_url;
    }
  }
  const values = tableFields[table].filter((field) => body[field] !== undefined);
  if (!values.length) return reply.code(400).send({ error: "No valid fields supplied" });
  const result = db.prepare(`INSERT INTO ${table} (${values.join(",")}) VALUES (${values.map(() => "?").join(",")})`)
    .run(...values.map((field) => body[field] as never));
  const created = db.prepare(`SELECT * FROM ${table} WHERE id=?`).get(result.lastInsertRowid) as Record<string, unknown>;
  if (table === "packaged_beer") {
    const { stampHumanFieldOwnership } = await import("./ingestion/jobs/field-ownership.js");
    stampHumanFieldOwnership({
      entityType: table,
      entityId: Number(created.id),
      fields: values
    });
  }
  queueBackgroundEnrichmentSafe(table, Number(created.id), created);
  return reply.code(201).send(withInventoryDisplayFields(table, created));
});

app.post<{ Body: unknown }>("/api/inventory/import-batch", {
  schema: { tags: ["Lookup"], summary: "Queue CSV/JSON UPCs for overnight list-only catalog lookup. Nothing is written until Import Review commit." }
}, async (request, reply) => {
  if (requireAdmin(request, reply)) return;
  const rows = readImportPayload(request.body);
  if (!rows.length) return reply.code(400).send({ error: "Send a CSV of UPCs, an array of items, or { items: [...] }" });
  if (rows.length > MAX_IMPORT_ROWS) return reply.code(400).send({ error: `Import up to ${MAX_IMPORT_ROWS} items at a time` });
  const seeded = seedImportQueue(rows);
  const started = startImportJob();
  return {
    queued: seeded.queued,
    skipped: seeded.skipped,
    started,
    running: importJobRunning() || started,
    counts: importQueueCounts()
  };
});

app.get<{ Querystring: { status?: string; kind?: string; reason?: string } }>("/api/inventory/import-queue", {
  schema: { tags: ["Lookup"], summary: "Import Review queue" }
}, async (request, reply) => {
  if (requireAdmin(request, reply)) return;
  const status = request.query.status === "pending" || request.query.status === "ready"
    || request.query.status === "needs_review" || request.query.status === "skipped"
    ? request.query.status as ImportRowStatus
    : "all";
  const kind = request.query.kind && isImportKind(request.query.kind) ? request.query.kind : "all";
  const reason = request.query.reason && isMissReason(request.query.reason) ? request.query.reason as MissReason : "all";
  return {
    rows: listImportQueue({ status, kind, reason }),
    counts: importQueueCounts(),
    running: importJobRunning()
  };
});

app.post<{ Body: { ids?: number[] } }>("/api/inventory/import-queue/commit", {
  schema: { tags: ["Lookup"], summary: "Write Ready import rows to the vault" }
}, async (request, reply) => {
  if (requireAdmin(request, reply)) return;
  const ids = Array.isArray(request.body?.ids)
    ? request.body.ids.map((id) => Number(id)).filter((id) => Number.isInteger(id) && id > 0)
    : undefined;
  return commitReadyImportRows(ids?.length ? ids : undefined);
});

app.post<{ Params: { id: string } }>("/api/inventory/import-queue/:id/skip", {
  schema: { tags: ["Lookup"], summary: "Skip an import row; it stays in the queue" }
}, async (request, reply) => {
  if (requireAdmin(request, reply)) return;
  const row = skipImportRow(Number(request.params.id));
  if (!row) return reply.code(404).send({ error: "Import row not found" });
  return row;
});

app.get<{ Params: { id: string } }>("/api/inventory/import-queue/:id", async (request, reply) => {
  if (requireAdmin(request, reply)) return;
  const row = getImportQueueRow(Number(request.params.id));
  if (!row) return reply.code(404).send({ error: "Import row not found" });
  return row;
});

app.post<{ Body: { force?: boolean } }>("/api/brews/sync", async (request, reply) => {
  if (requireAdmin(request, reply)) return;
  if (!isBrewfatherConfigured()) return reply.code(400).send({ error: "Brewfather is not configured" });
  try {
    return await syncBrews({ force: Boolean(request.body?.force) });
  } catch (error) {
    const status = error instanceof BrewfatherError ? error.statusCode : 502;
    return reply.code(status).send({ error: error instanceof Error ? error.message : "Could not sync Brewfather" });
  }
});

app.post<{ Body: { force?: boolean } }>("/api/taps/sync", async (request, reply) => {
  if (requireAdmin(request, reply)) return;
  if (!isTaplistIoConfigured()) return reply.code(400).send({ error: "Taplist.io is not configured" });
  try {
    return await syncTapsFromTaplistIo({ force: Boolean(request.body?.force) });
  } catch (error) {
    const status = error instanceof TaplistIoError ? error.statusCode : 502;
    return reply.code(status).send({ error: error instanceof Error ? error.message : "Could not sync Taplist.io" });
  }
});

app.put<{ Params: { table: string; id: string }; Body: Record<string, unknown> }>("/api/inventory/:table/:id", async (request, reply) => {
  if (requireAdmin(request, reply)) return;
  const table = request.params.table;
  if (!tables.has(table)) return reply.code(404).send({ error: "Unknown module" });
  if (table === "packaged_beer" && String(request.body.upc ?? "").trim()) {
    const upc = canonicalGtin(String(request.body.upc));
    if (!upc) return reply.code(400).send({ error: "Packaged beer UPC must be a valid GTIN" });
    request.body.upc = upc;
  }
  const existing = db.prepare(`SELECT * FROM ${table} WHERE id=?`).get(request.params.id) as Record<string, unknown> | undefined;
  if (!existing) return reply.code(404).send({ error: "Item not found" });
  if (table === "spirits" && (
    spiritInventoryRowLooksLikeBeer(request.body)
    || spiritInventoryRowLooksLikeBeer({ ...existing, ...request.body })
  )) {
    return reply.code(400).send({ error: "Beer belongs in Packaged Beer, not Spirits & Mixers" });
  }
  const body = table === "brews"
    ? prepareBrewWrite({ ...request.body }, existing)
    : table === "packaged_beer"
      ? preparePackagedWrite({ ...request.body })
      : table === "spirits"
        ? prepareSpiritWrite({ ...request.body })
        : { ...request.body };
  // Compare the Keeper-submitted image to the stored one before localization.
  if (table === "brews") applyBrewImageOwnershipOnWrite(body, existing);
  if (typeof body.image_url === "string" && body.image_url) {
    const canonical = canonicalizeLocalImageUrl(body.image_url, {
      origin: requestAppOrigin(request)
    });
    if (canonical) {
      body.image_url = canonical;
    } else if (!isLocalImagePath(body.image_url)) {
      body.image_url = await localizeImage(body.image_url) ?? body.image_url;
    }
  }
  const values = tableFields[table].filter((field) => body[field] !== undefined);
  if (!values.length) return reply.code(400).send({ error: "No valid fields supplied" });
  db.prepare(`UPDATE ${table} SET ${values.map((f) => `${f}=?`).join(",")},updated_at=CURRENT_TIMESTAMP WHERE id=?`)
    .run(...values.map((field) => body[field] as never), request.params.id);
  const updated = db.prepare(`SELECT * FROM ${table} WHERE id=?`).get(request.params.id) as Record<string, unknown>;
  maybeInventoryPour(table, existing, updated);
  if (table === "packaged_beer") {
    const { stampHumanFieldOwnership } = await import("./ingestion/jobs/field-ownership.js");
    stampHumanFieldOwnership({
      entityType: table,
      entityId: Number(updated.id),
      fields: values
    });
  }
  queueBackgroundEnrichmentSafe(table, Number(updated.id), updated);
  return withInventoryDisplayFields(table, updated);
});

app.delete<{ Params: { table: string; id: string } }>("/api/inventory/:table/:id", async (request, reply) => {
  if (requireAdmin(request, reply)) return;
  if (!isInventoryTable(request.params.table)) return reply.code(404).send({ error: "Unknown module" });
  const result = deleteInventoryItemSafely(request.params.table, Number(request.params.id));
  if (result.status === "busy") {
    return reply.code(409).send({ error: "Enrichment is still running. Wait a moment and try Remove again." });
  }
  return reply.code(204).send();
});

app.get("/api/admin/inventory/cleanup-preview", {
  schema: { tags: ["Admin"], summary: "Preview inventory hygiene findings without changing data" }
}, async (request, reply) => {
  if (requireAdmin(request, reply)) return;
  return previewInventoryCleanup();
});

app.get("/api/admin/inventory/recount-preview", {
  schema: { tags: ["Admin"], summary: "Preview per-section shelf counts before zeroing for a physical re-inventory" }
}, async (request, reply) => {
  if (requireAdmin(request, reply)) return;
  return previewShelfRecount();
});

app.post<{ Body: { tables?: unknown; confirm?: string } }>("/api/admin/inventory/zero-counts", {
  schema: { tags: ["Admin"], summary: "Zero stock counts on selected shelf sections while preserving all bottle records and metadata" }
}, async (request, reply) => {
  if (requireAdmin(request, reply)) return;
  if (request.body?.confirm !== "ZERO") {
    return reply.code(400).send({ error: "Confirm zeroing shelf counts before proceeding" });
  }
  const tables = normalizeRecountTables(request.body?.tables);
  if (!tables.length) {
    return reply.code(400).send({ error: "Select at least one shelf section to zero" });
  }
  return zeroShelfCountsForRecount(tables);
});

/**
 * Read-only enrichment / review state.
 * Guests receive a redacted tasting/image projection only.
 * Keepers receive the full review model (optional diagnostics when authenticated).
 * Mutations use requireAdmin routes: queue, rerun, verify-field, resolve-conflict.
 */
app.get<{ Params: { table: string; id: string } }>("/api/inventory/:table/:id/enrichment", {
  schema: {
    tags: ["Lookup"],
    summary: "Bottle enrichment / review state (provenance, jobs, tasting notes, image)"
  }
}, async (request, reply) => {
  const table = request.params.table;
  if (!isEnrichmentEntityType(table)) {
    return reply.code(404).send({ error: "Enrichment not available for this module" });
  }
  const id = Number(request.params.id);
  if (!Number.isFinite(id) || id <= 0) return reply.code(400).send({ error: "Invalid id" });
  const admin = isAdmin(request.headers.authorization);
  const view = buildBottleEnrichmentView({
    entityType: table,
    entityId: id,
    includeDiagnostics: admin
  });
  if (!view) return reply.code(404).send({ error: "Item not found" });
  return serializeEnrichmentViewForCaller(view, { admin });
});

/**
 * Keeper-only: queue or retry enrichment jobs for a single shelf bottle.
 * Enqueues background work only — does not run enrichment in-request.
 */
app.post<{
  Params: { table: string; id: string };
  Body: { jobTypes?: string[]; mode?: string };
}>("/api/inventory/:table/:id/enrichment/queue", {
  schema: {
    tags: ["Admin"],
    summary: "Queue or retry enrichment jobs for one inventory bottle"
  }
}, async (request, reply) => {
  if (requireAdmin(request, reply)) return;
  const table = request.params.table;
  if (!isEnrichmentEntityType(table)) {
    return reply.code(404).send({ error: "Enrichment not available for this module" });
  }
  const id = Number(request.params.id);
  if (!Number.isFinite(id) || id <= 0) return reply.code(400).send({ error: "Invalid id" });

  const jobTypes = normalizeItemEnrichmentJobTypes(request.body?.jobTypes);
  if (jobTypes === null) {
    return reply.code(400).send({ error: "jobTypes must be metadata, tasting_notes, and/or image" });
  }
  const mode = normalizeItemEnrichmentQueueMode(request.body?.mode);
  if (mode === null) {
    return reply.code(400).send({ error: "mode must be missing or retry" });
  }

  const result = queueItemEnrichment({
    entityType: table,
    entityId: id,
    jobTypes: jobTypes ?? undefined,
    mode: mode ?? undefined
  });
  if ("error" in result) {
    return reply.code(result.statusCode).send({ error: result.error });
  }
  return result;
});

/**
 * Keeper-only: explicit single-job rerun/retry (thin wrapper over queue semantics).
 */
app.post<{
  Params: { table: string; id: string };
  Body: { jobType?: string };
}>("/api/inventory/:table/:id/enrichment/rerun", {
  schema: {
    tags: ["Admin"],
    summary: "Rerun or retry one enrichment job for an inventory bottle"
  }
}, async (request, reply) => {
  if (requireAdmin(request, reply)) return;
  const result = rerunItemEnrichmentJob({
    entityType: request.params.table,
    entityId: Number(request.params.id),
    jobType: request.body?.jobType
  });
  if ("error" in result) {
    return reply.code(result.statusCode).send({ error: result.error });
  }
  return result;
});

/**
 * Keeper-only: mark packaged-beer ABV/style as human-owned without changing the value.
 */
app.post<{
  Params: { table: string; id: string };
  Body: { field?: string };
}>("/api/inventory/:table/:id/enrichment/verify-field", {
  schema: {
    tags: ["Admin"],
    summary: "Mark a supported enrichment field as Keeper-confirmed"
  }
}, async (request, reply) => {
  if (requireAdmin(request, reply)) return;
  const result = verifyEnrichmentField({
    entityType: request.params.table,
    entityId: Number(request.params.id),
    field: request.body?.field
  });
  if ("error" in result) {
    return reply.code(result.statusCode).send({ error: result.error });
  }
  return result;
});

/**
 * Keeper-only: resolve a displayed enrichment conflict.
 * Client chooses keep|accept; server derives the trusted competing value.
 */
app.post<{
  Params: { table: string; id: string };
  Body: {
    field?: string;
    choice?: string;
    value?: unknown;
    competingValue?: unknown;
    replacement?: unknown;
  };
}>("/api/inventory/:table/:id/enrichment/resolve-conflict", {
  schema: {
    tags: ["Admin"],
    summary: "Resolve a trusted enrichment field conflict"
  }
}, async (request, reply) => {
  if (requireAdmin(request, reply)) return;
  const result = resolveEnrichmentConflict({
    entityType: request.params.table,
    entityId: Number(request.params.id),
    field: request.body?.field,
    choice: request.body?.choice,
    value: request.body?.value,
    competingValue: request.body?.competingValue,
    replacement: request.body?.replacement
  });
  if ("error" in result) {
    return reply.code(result.statusCode).send({ error: result.error });
  }
  return result;
});

/**
 * Keeper-only: move a beer to another tap position, or swap with an occupied tap.
 * Exchanges tap_number only — row ids (and enrichment/reviews/votes) stay with each beer.
 */
app.post<{ Params: { id: string }; Body: { to_tap_number?: unknown } }>("/api/inventory/taps/:id/reassign", {
  schema: {
    tags: ["Admin"],
    summary: "Move or swap a tap beer to another tap number"
  }
}, async (request, reply) => {
  if (requireAdmin(request, reply)) return;
  const id = Number(request.params.id);
  const toTapNumber = parseTapDestination(request.body?.to_tap_number);
  if (toTapNumber == null) {
    return reply.code(400).send({ error: "to_tap_number must be an integer from 1 to 7" });
  }
  const result = reassignTap(id, toTapNumber);
  if (!result.ok) {
    return reply.code(result.statusCode).send({ error: result.error });
  }
  return {
    noop: result.noop,
    swapped: result.swapped,
    from_tap_number: result.from_tap_number,
    to_tap_number: result.to_tap_number,
    taps: result.taps.map((row) =>
      serializeInventoryItemForCaller("taps", withInventoryDisplayFields("taps", row), { admin: true })
    )
  };
});

/**
 * Keeper-only: queue commercial tap beer identity/image enrichment.
 * Reuses official packaged-beer discovery under exact/strong identity.
 * Homebrew taps are rejected. Does not run enrichment in-request.
 */
app.post<{ Params: { id: string } }>("/api/inventory/taps/:id/enrich-beer", {
  schema: {
    tags: ["Admin"],
    summary: "Queue commercial tap beer identity and imagery enrichment"
  }
}, async (request, reply) => {
  if (requireAdmin(request, reply)) return;
  const id = Number(request.params.id);
  const result = queueCommercialTapEnrichment(id);
  if (!result.ok) {
    return reply.code(result.statusCode).send({
      error: result.error,
      reason: result.reason ?? null,
      status: result.status ?? null
    });
  }
  return {
    tapId: id,
    queued: true,
    created: result.created,
    jobId: result.job.id,
    status: result.job.status
  };
});

/**
 * Keeper-only: commercial tap enrichment status / last result.
 * Guests must not see job diagnostics.
 */
app.get<{ Params: { id: string } }>("/api/inventory/taps/:id/enrich-beer", {
  schema: {
    tags: ["Admin"],
    summary: "Commercial tap beer enrichment status"
  }
}, async (request, reply) => {
  if (requireAdmin(request, reply)) return;
  const id = Number(request.params.id);
  if (!Number.isFinite(id) || id <= 0) return reply.code(400).send({ error: "Invalid id" });
  const view = buildCommercialTapEnrichmentView(id);
  if (!view) return reply.code(404).send({ error: "Tap not found" });
  return view;
});

app.get<{ Params: { table: string; id: string } }>("/api/inventory/:table/:id/reviews", async (request, reply) => {
  if (!REVIEW_TABLES.has(request.params.table)) return reply.code(404).send({ error: "Unknown module" });
  return listReviews(request.params.table, Number(request.params.id));
});

app.post<{ Params: { table: string; id: string }; Body: { author?: string; body?: string } }>("/api/inventory/:table/:id/reviews", {
  schema: { tags: ["Reviews"], summary: "Post a guest review" }
}, async (request, reply) => {
  if (!REVIEW_TABLES.has(request.params.table)) return reply.code(404).send({ error: "Unknown module" });
  try {
    const review = createReview(request.params.table, Number(request.params.id), request.body.author ?? "", request.body.body ?? "");
    return reply.code(201).send(review);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not save review";
    const code = /not found/i.test(message) ? 404 : 400;
    return reply.code(code).send({ error: message });
  }
});

app.delete<{ Params: { id: string } }>("/api/reviews/:id", {
  schema: { tags: ["Reviews"], summary: "Delete a guest review" }
}, async (request, reply) => {
  if (requireAdmin(request, reply)) return;
  if (!deleteReview(Number(request.params.id))) return reply.code(404).send({ error: "Review not found" });
  return reply.code(204).send();
});

app.get<{ Params: { table: string; id: string }; Querystring: { voter?: string } }>("/api/inventory/:table/:id/votes", {
  schema: { tags: ["Votes"], summary: "Vote tally for a bottle" }
}, async (request, reply) => {
  if (!VOTE_TABLES.has(request.params.table)) return reply.code(404).send({ error: "Unknown module" });
  return getVoteTally(request.params.table, Number(request.params.id), request.query.voter);
});

app.post<{ Params: { table: string; id: string }; Body: { voter?: string; value?: number } }>("/api/inventory/:table/:id/votes", {
  schema: { tags: ["Votes"], summary: "Cast or clear a guest vote" }
}, async (request, reply) => {
  if (!VOTE_TABLES.has(request.params.table)) return reply.code(404).send({ error: "Unknown module" });
  try {
    return castVote(request.params.table, Number(request.params.id), request.body.voter ?? "", Number(request.body.value));
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not save vote";
    const code = /not found/i.test(message) ? 404 : 400;
    return reply.code(code).send({ error: message });
  }
});

app.get<{ Querystring: { voter?: string } }>("/api/next", {
  schema: { tags: ["Votes"], summary: "Guest boards for the next bottle, keg, and brew" }
}, async (request) => {
  try {
    return listNextBoards(request.query.voter);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not load the board";
    return { shelf: [], keg: [], brew: [], error: message };
  }
});

app.post<{ Body: { voter?: string; board?: string; kind?: string; name?: string; maker?: string; note?: string; image_url?: string } }>("/api/next", {
  schema: { tags: ["Votes"], summary: "Add a What's next card" }
}, async (request, reply) => {
  const board = request.body?.board;
  if ((board === "keg" || board === "brew") && requireAdmin(request, reply)) return;
  try {
    return addNextRequest(request.body ?? {});
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not add that";
    return reply.code(400).send({ error: message });
  }
});

app.post<{ Params: { id: string }; Body: { voter?: string; value?: number } }>("/api/next/:id/vote", {
  schema: { tags: ["Votes"], summary: "Cast or clear a vote on What's next" }
}, async (request, reply) => {
  try {
    return voteNextRequest(Number(request.params.id), request.body?.voter ?? "", request.body?.value);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not save vote";
    const code = /not found/i.test(message) ? 404 : 400;
    return reply.code(code).send({ error: message });
  }
});

app.delete<{ Params: { id: string } }>("/api/next/:id", {
  schema: { tags: ["Votes"], summary: "Remove a What's next card" }
}, async (request, reply) => {
  if (requireAdmin(request, reply)) return;
  if (!deleteNextRequest(Number(request.params.id))) return reply.code(404).send({ error: "Request not found" });
  return reply.code(204).send();
});

app.get("/api/cocktails/match", async () => {
  const shelf = currentShelf();
  const cocktails = listActiveCocktails();
  return cocktails.map((cocktail) => {
    const matched = matchCocktail(cocktail, shelf);
    return { ...cocktail, ...matched };
  });
});

app.get("/api/overview", { schema: { tags: ["System"], summary: "House snapshot for the Overview page" } }, async (request) => {
  const spirits = db.prepare("SELECT * FROM spirits").all() as Array<Record<string, unknown>>;
  const taps = db.prepare("SELECT * FROM taps ORDER BY tap_number ASC").all() as Array<Record<string, unknown>>;
  const brews = db.prepare("SELECT * FROM brews").all() as Array<Record<string, unknown>>;
  const packaged = db.prepare("SELECT * FROM packaged_beer").all() as Array<Record<string, unknown>>;
  const wines = db.prepare("SELECT * FROM wines").all() as Array<Record<string, unknown>>;
  const shelf = buildShelf(spirits, wines, packaged, taps);
  const cocktails = listActiveCocktails()
    .map((cocktail) => ({ ...cocktail, ...matchCocktail(cocktail, shelf) }));
  const snap = buildOverview({
    spirits,
    taps,
    brews,
    packaged,
    wines,
    cocktails,
    pours: listTonightPours(),
    keeperName: keeperName()
  });
  return serializeOverviewForCaller(snap, { admin: isAdmin(request.headers.authorization) });
});

function restockThresholds() {
  return parseRestockThresholds({
    restockPackagedBelow: getSetting("restockPackagedBelow"),
    restockSpiritFill: getSetting("restockSpiritFill"),
    restockWineBelow: getSetting("restockWineBelow")
  });
}

function restockPayload() {
  const spirits = db.prepare("SELECT * FROM spirits").all() as Array<Record<string, unknown>>;
  const packaged = db.prepare("SELECT * FROM packaged_beer").all() as Array<Record<string, unknown>>;
  const wines = db.prepare("SELECT * FROM wines").all() as Array<Record<string, unknown>>;
  const taps = db.prepare("SELECT * FROM taps").all() as Array<Record<string, unknown>>;
  const shelf = buildShelf(spirits, wines, packaged, taps);
  const cocktails = listActiveCocktails()
    .map((cocktail) => ({ ...cocktail, ...matchCocktail(cocktail, shelf) }));
  const thresholds = restockThresholds();
  const items = buildRestockList({
    spirits,
    wines,
    packaged,
    cocktails,
    wanted: listWanted(),
    got: listRestockGot(),
    thresholds
  });
  return { items, thresholds, ...restockSummary(items) };
}

app.get("/api/restock", { schema: { tags: ["System"], summary: "Bottles and mixers to pick up" } }, async (request, reply) => {
  if (requireAdmin(request, reply)) return;
  return restockPayload();
});

app.post<{ Body: { key?: string; got?: boolean } }>("/api/restock/check", async (request, reply) => {
  if (requireAdmin(request, reply)) return;
  try {
    setRestockGot(request.body.key ?? "", request.body.got !== false);
    return restockPayload();
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not update the restock list";
    return reply.code(400).send({ error: message });
  }
});

app.post<{ Body: { name?: string; note?: string; label?: string } }>("/api/restock/wanted", async (request, reply) => {
  if (requireAdmin(request, reply)) return;
  try {
    createWanted(request.body ?? {});
    return restockPayload();
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not add that to the wanted list";
    return reply.code(400).send({ error: message });
  }
});

app.delete<{ Params: { id: string } }>("/api/restock/wanted/:id", async (request, reply) => {
  if (requireAdmin(request, reply)) return;
  if (!deleteWanted(Number(request.params.id))) return reply.code(404).send({ error: "Wanted item not found" });
  return restockPayload();
});

async function handleBarcodeLookup(
  request: { params: { code: string }; query: { enrich?: string; refresh?: string; force?: string; kind?: string }; headers: { authorization?: string } },
  reply: { code: (n: number) => { send: (v: unknown) => unknown } }
) {
  const forceRefresh = request.query.refresh === "true" || request.query.refresh === "1"
    || request.query.force === "true" || request.query.force === "1";
  const kind: ImportKind | undefined = request.query.kind && isImportKind(request.query.kind)
    ? request.query.kind
    : undefined;
  try {
    const result = await identifyByBarcode(request.params.code, { forceRefresh, kind, mode: "live" });
    // Import Review is a keeper queue. Public GET lookups must not write it.
    if (isAdmin(request.headers.authorization) && !isReadyLookup(result)) queueLookupResult(result);
    return result;
  } catch (error) {
    app.log.error({ error }, "Barcode lookup failed");
    return reply.code(502).send({ error: "Barcode lookup failed" });
  }
}

app.get<{ Querystring: { code?: string; upc?: string; enrich?: string; refresh?: string; force?: string; kind?: string } }>(
  "/api/lookup/barcode",
  { schema: { tags: ["Lookup"], summary: "Barcode lookup (vault → cache → FWGS → COLA list → Open Food Facts)" } },
  async (request, reply) => {
    const code = String(request.query.code ?? request.query.upc ?? "").trim();
    if (!code) return reply.code(400).send({ error: "Pass ?code=<barcode>" });
    return handleBarcodeLookup({ params: { code }, query: request.query, headers: request.headers }, reply);
  }
);

app.get<{ Params: { code: string }; Querystring: { enrich?: string; refresh?: string; force?: string; kind?: string } }>(
  "/api/scan/upc/:code",
  { schema: { tags: ["Lookup"], summary: "Barcode lookup pipeline" } },
  handleBarcodeLookup
);

app.get<{ Params: { code: string }; Querystring: { enrich?: string; refresh?: string; force?: string; kind?: string } }>(
  "/api/lookup/:code",
  { schema: { tags: ["Lookup"], summary: "Barcode lookup pipeline" } },
  handleBarcodeLookup
);

app.post<{ Body: { image?: string; imageBase64?: string; base64Image?: string } }>("/api/scan/label", {
  schema: { tags: ["Lookup"], summary: "Barcode-first label scan (exact lookup, then dedicated vision)" }
}, async (request, reply) => {
  if (requireAdmin(request, reply)) return;
  const image = String(request.body?.image ?? request.body?.imageBase64 ?? request.body?.base64Image ?? "").trim();
  if (!image) return reply.code(400).send({ error: "Base64 image required" });
  try {
    const raw = image.replace(/^data:image\/[a-z0-9.+-]+;base64,/i, "");
    const buffer = Buffer.from(raw, "base64");
    if (!buffer.length) return reply.code(400).send({ error: "Base64 image required" });
    return await identifyFromLabelImageBuffer(buffer, {
      saveImage: (buf) => {
        try {
          return saveImageBuffer(buf);
        } catch {
          return "";
        }
      },
      visionWithCallLlm: (prompt, imageBase64) => callLlm({
        prompt,
        image: imageBase64,
        validate: validateVisionLabelText
      }),
      log: (message, fields) => {
        if (fields) app.log.info(fields, message);
        else app.log.info(message);
      }
    });
  } catch (error) {
    app.log.error({ error }, "Label scan request failed");
    const status = error instanceof AiRequestError ? error.statusCode : 502;
    return reply.code(status).send({ error: error instanceof Error ? error.message : "Could not read that label" });
  }
});

app.get<{ Querystring: { q?: string; table?: string } }>("/api/search/bottles", {
  schema: { tags: ["Lookup"], summary: "Search vault, beer cache, Catalog.beer, and COLA by bottle name" }
}, async (request, reply) => {
  const q = request.query.q?.trim() ?? "";
  if (q.length < 2) return { results: [] };
  try {
    return await searchBottles(q, { table: request.query.table });
  } catch (error) {
    app.log.error({ error }, "Bottle search failed");
    return reply.code(502).send({ error: "Bottle search failed" });
  }
});

app.post<{ Body: { upc?: string; hit?: BottleSearchHit } }>("/api/beer/remember", {
  schema: { tags: ["Lookup"], summary: "Remember a beer UPC mapping for faster future scans" }
}, async (request, reply) => {
  if (requireAdmin(request, reply)) return;
  const upc = String(request.body?.upc ?? "").trim();
  const hit = request.body?.hit;
  if (!upc || !hit?.product) return reply.code(400).send({ error: "UPC and hit required" });
  const canonicalUpc = canonicalGtin(upc);
  if (!canonicalUpc) return reply.code(400).send({ error: "Valid GTIN required" });
  await rememberBeerFromHit(canonicalUpc, hit);
  return { ok: true };
});

app.get<{ Params: { ttbId: string }; Querystring: { upc?: string } }>("/api/cola/enrich/:ttbId", {
  schema: { tags: ["Lookup"], summary: "Fetch COLA detail and localize label image" }
}, async (request, reply) => {
  if (!isColaConfigured()) return reply.code(400).send({ error: "COLA_API_KEY is not configured" });
  try {
    return await enrichColaRecord(request.params.ttbId, request.query.upc ?? "");
  } catch (error) {
    app.log.error({ error }, "COLA enrich failed");
    return reply.code(502).send({ error: "Could not enrich COLA record" });
  }
});

app.get("/api/cola/quota", {
  schema: { tags: ["Lookup"], summary: "COLA Cloud API quota remaining" }
}, async (_request, reply) => {
  if (!isColaConfigured()) {
    return { configured: false, message: "Set COLA_API_KEY to enable COLA Cloud lookups." };
  }
  try {
    return await fetchColaQuota();
  } catch (error) {
    app.log.warn({ error }, "COLA quota check failed");
    return reply.code(502).send({ error: "Unable to read COLA Cloud quota", configured: true });
  }
});

const imageTypes: Record<string, string> = {
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
  ".gif": "image/gif",
  ".heic": "image/heic",
  ".heif": "image/heif"
};

app.post("/api/media/upload", {
  schema: { tags: ["Lookup"], summary: "Upload a bottle photo for inventory" }
}, async (request, reply) => {
  if (requireAdmin(request, reply)) return;
  try {
    const file = await request.file();
    if (!file) return reply.code(400).send({ error: "Image required" });
    const buffer = await file.toBuffer();
    const url = saveImageBuffer(buffer, file.mimetype, file.filename);
    return { url };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not save image";
    const code = /too large|filesize|JPEG|PNG|required|limit/i.test(message) ? 400 : 500;
    return reply.code(code).send({ error: message });
  }
});

app.get<{ Params: { file: string } }>("/api/media/images/:file", {
  schema: { tags: ["Lookup"], summary: "Serve a locally cached bottle label image" }
}, async (request, reply) => {
  const file = basename(request.params.file);
  if (!file || file !== request.params.file || file.includes("..")) {
    return reply.code(400).send({ error: "Invalid image path" });
  }
  const path = join(imagesDir, file);
  if (!existsSync(path)) return reply.code(404).send({ error: "Image not found" });
  return reply.type(imageTypes[extname(file).toLowerCase()] ?? "application/octet-stream").send(createReadStream(path));
});

function resolveAiConfig() {
  return resolveAiConfigFromEnv(process.env, {
    aiProvider: getSetting("aiProvider"),
    aiApiKey: getSetting("aiApiKey"),
    aiModel: getSetting("aiModel")
  });
}

const aiCallDeps = () => ({
  env: process.env,
  settings: {
    aiProvider: getSetting("aiProvider"),
    aiApiKey: getSetting("aiApiKey"),
    aiModel: getSetting("aiModel")
  },
  logger: app.log
});

/**
 * Shared LLM entry: optional AI_FALLBACK_PROVIDER is handled in ai_client.
 * Pass `validate` for structured JSON workflows so unusable output can fall back.
 */
async function callLlm(
  promptOrOptions: string | CallLlmOptions,
  image?: string,
  timeoutMs = AI_TIMEOUT_MS,
  maxTokens?: number
) {
  if (typeof promptOrOptions === "string") {
    return callLlmClient(promptOrOptions, image, timeoutMs, maxTokens, aiCallDeps());
  }
  return callLlmClient({ ...aiCallDeps(), ...promptOrOptions });
}

app.post<{ Body: { prompt?: string; required_bottle?: RequiredBottleRef; mode?: string; previous_recipe?: unknown; refinement?: string } }>("/api/ai/mixologist", async (request, reply) => {
  const mode = request.body?.mode ?? "generate";
  if (mode !== "generate" && mode !== "retry" && mode !== "refine") {
    return reply.code(400).send({ error: "Unknown mixologist mode." });
  }
  const shelf = mixologistShelfSummary(currentShelf());
  const requiredRef = request.body?.required_bottle;
  const requiredBottle = requiredRef ? requiredBottleFromRef(requiredRef) : null;
  let previous: MixologistPromptRecipe | null = null;
  let refinement = "";
  let requestText: string;
  if (mode === "retry" || mode === "refine") {
    const prompt = request.body?.prompt ?? "";
    if (mode === "refine" && !prompt.trim()) {
      return reply.code(400).send({ error: "The original request is required to adjust this drink." });
    }
    if (mode === "retry" && !prompt.trim() && !requiredBottle) {
      return reply.code(400).send({ error: "The original request is required to try another." });
    }
    if (mode === "refine") {
      refinement = String(request.body?.refinement ?? "");
      if (!refinement.trim()) return reply.code(400).send({ error: "Tell the mixologist what to change." });
    }
    try {
      previous = parseGeneratedRecipe(JSON.stringify(request.body?.previous_recipe ?? null));
    } catch (error) {
      if (error instanceof AiRecipeParseError) {
        return reply.code(400).send({ error: mode === "refine" ? "A current recipe is required to adjust this drink." : "A previous recipe is required to try another." });
      }
      throw error;
    }
    requestText = mode === "refine"
      ? mixologistRefineRequest(prompt, previous, refinement, requiredBottle)
      : mixologistRetryRequest(prompt, previous, requiredBottle);
  } else {
    requestText = mixologistGenerateRequest(request.body?.prompt, requiredBottle);
  }
  try {
    const result = await callLlm({
      prompt: mixologistLlmPrompt(shelf, requestText),
      timeoutMs: AI_MIXOLOGIST_PROVIDER_TIMEOUT_MS,
      validate: (raw) => {
        parseGeneratedRecipe(raw);
      }
    });
    let recipe = parseGeneratedRecipe(result);
    if (requiredBottle && !generatedRecipeIncludesBottle(recipe, requiredBottle)) {
      const followUp = previous
        ? mode === "refine"
          ? mixologistRefineRequest(request.body?.prompt ?? "", previous, refinement, requiredBottle)
          : mixologistRetryRequest(request.body?.prompt ?? "", previous, requiredBottle)
        : "";
      const enforcement = followUp
        ? `${mixologistRequiredBottleRetryPrompt(requiredBottle)}\n\n${followUp}`
        : mixologistRequiredBottleRetryPrompt(requiredBottle);
      // Semantic miss (valid JSON, wrong bottle) is not a structural failure — second prompt, no schema-driven fallback loop.
      const retry = await callLlm({
        prompt: mixologistLlmPrompt(shelf, enforcement),
        timeoutMs: AI_MIXOLOGIST_PROVIDER_TIMEOUT_MS,
        validate: (raw) => {
          parseGeneratedRecipe(raw);
        }
      });
      recipe = parseGeneratedRecipe(retry);
      if (!generatedRecipeIncludesBottle(recipe, requiredBottle)) {
        return reply.code(502).send({ error: "Couldn't find a drink for this bottle yet." });
      }
    }
    return { recipe };
  } catch (error) {
    app.log.error({ error }, "AI mixologist request failed");
    if (error instanceof AiRecipeParseError) {
      return reply.code(502).send({ error: requiredBottle ? "Couldn't find a drink for this bottle yet." : error.message });
    }
    const status = error instanceof AiRequestError ? error.statusCode : 502;
    const message = error instanceof AiRequestError ? error.message : "The AI service could not be reached. Check your provider settings and network connection.";
    return reply.code(status).send({ error: requiredBottle ? "Couldn't find a drink for this bottle yet." : message });
  }
});

app.post<{ Body: { url?: string } }>("/api/cocktails/import", async (request, reply) => {
  if (requireAdmin(request, reply)) return;
  const url = String(request.body?.url ?? "").trim();
  if (!url) return reply.code(400).send({ error: "Paste a recipe link." });
  try {
    const { html, finalUrl } = await fetchPublicHtml(url);
    try {
      const recipe = enrichImportedRecipeImage(parseRecipeHtml(html, finalUrl), html, finalUrl);
      return { recipe, source: "page" };
    } catch (parseError) {
      const { provider, key } = resolveAiConfig();
      if (provider === "ollama" || key) {
        try {
          const extracted = await callLlm({
            prompt: `Extract a cocktail recipe from this page. Return ONLY JSON with keys name, ingredients (array of strings), method, glassware, garnish, season (All|Spring|Summer|Fall|Winter|Holiday), notes. Page text: ${recipeTextForAi(html)}`,
            validate: (raw) => {
              parseGeneratedRecipe(raw);
            }
          });
          const parsed = parseGeneratedRecipe(extracted);
          const image = metaContent(html, "og:image") || metaContent(html, "twitter:image");
          let imageUrl = "";
          if (image) {
            try { imageUrl = new URL(image, finalUrl).href; } catch { imageUrl = image; }
          }
          const recipe = enrichImportedRecipeImage(
            { ...parsed, image_url: imageUrl, source_url: finalUrl },
            html,
            finalUrl
          );
          return { recipe, source: "ai" };
        } catch {
          // Fall through to the original parse error.
        }
      }
      throw parseError;
    }
  } catch (error) {
    const status = error instanceof RecipeImportError ? error.statusCode : 502;
    const message = error instanceof RecipeImportError ? error.message : "Could not read that recipe link.";
    return reply.code(status).send({ error: message });
  }
});

app.post<{ Body: GeneratedRecipe }>("/api/cocktails/custom", async (request, reply) => {
  if (requireAdmin(request, reply)) return;
  const recipe = request.body;
  if (!recipe.name || !Array.isArray(recipe.ingredients) || !recipe.ingredients.length || !recipe.method) {
    return reply.code(400).send({ error: "A name, ingredients, and method are required." });
  }
  // Image enrichment is additive: localization failure must not block import,
  // and we never hotlink a failed remote download.
  let imageUrl = "";
  try {
    const localized = await localizeImage(recipe.image_url);
    imageUrl = acceptLocalizedCocktailImage(localized, recipe.image_url);
  } catch {
    imageUrl = isLocalImagePath(recipe.image_url) ? String(recipe.image_url) : "";
  }
  const fav = recipe.bartender_fav ? 1 : 0;
  const name = recipe.name.trim();
  purgeExpiredCocktails();
  const existing = db.prepare("SELECT image_url FROM cocktails WHERE name=?").get(name) as
    | { image_url?: string }
    | undefined;
  // Existing images always win — never overwrite on re-import / conflict upsert.
  if (existing && String(existing.image_url ?? "").trim()) {
    imageUrl = String(existing.image_url).trim();
  }
  db.prepare(`INSERT INTO cocktails(name,collection,ingredients,glassware,garnish,method,notes,season,image_url,source_url,bartender_fav,expires_at)
    VALUES(?, 'Custom Cocktails', ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL)
    ON CONFLICT(name) DO UPDATE SET collection='Custom Cocktails',ingredients=excluded.ingredients,
    glassware=excluded.glassware,garnish=excluded.garnish,method=excluded.method,notes=excluded.notes,season=excluded.season,
    image_url=CASE WHEN length(trim(cocktails.image_url)) > 0 THEN cocktails.image_url ELSE excluded.image_url END,
    source_url=excluded.source_url,bartender_fav=excluded.bartender_fav,expires_at=NULL`)
    .run(
      name, JSON.stringify(recipe.ingredients), recipe.glassware || "Rocks", recipe.garnish || "",
      recipe.method, recipe.notes || "", recipe.season || "All", imageUrl, recipe.source_url || "", fav
    );
  return reply.code(201).send(db.prepare("SELECT * FROM cocktails WHERE name=?").get(name));
});

app.post("/api/cocktails/generated", async (request, reply) => {
  const authHeader = request.headers.authorization;
  if (authHeader && !isAdmin(authHeader)) {
    return reply.code(401).send({ error: "Keeper session expired or invalid" });
  }
  const keeper = Boolean(authHeader);
  let recipe: GeneratedRecipe;
  try {
    recipe = parseGeneratedRecipeSave(request.body);
  } catch (error) {
    if (error instanceof AiRecipeParseError) return reply.code(400).send({ error: error.message });
    throw error;
  }
  const now = new Date();
  purgeExpiredCocktails(sqliteUtc(now));
  const expiresAt = keeper ? null : guestCocktailExpiresAt(now);
  try {
    const inserted = db.prepare(`INSERT INTO cocktails(
      name, collection, ingredients, glassware, garnish, method, notes, season,
      image_url, source_url, bartender_fav, expires_at
    ) VALUES (?, 'Custom Cocktails', ?, ?, ?, ?, ?, ?, '', '', 0, ?)`).run(
      recipe.name,
      JSON.stringify(recipe.ingredients),
      recipe.glassware,
      recipe.garnish,
      recipe.method,
      recipe.notes,
      recipe.season,
      expiresAt
    );
    const row = db.prepare("SELECT * FROM cocktails WHERE id=?").get(inserted.lastInsertRowid) as Record<string, unknown>;
    if (!keeper) delete row.expires_at;
    return reply.code(201).send({ temporary: !keeper, cocktail: row });
  } catch (error) {
    if (error instanceof Error && /UNIQUE constraint failed: cocktails\.name/.test(error.message)) {
      return reply.code(409).send({ error: "A cocktail with that name already exists." });
    }
    throw error;
  }
});

app.post<{ Params: { id: string } }>("/api/cocktails/:id/find-image", {
  schema: {
    tags: ["Admin"],
    summary: "Find a trustworthy photo for one cocktail (fill-missing only)"
  }
}, async (request, reply) => {
  if (requireAdmin(request, reply)) return;
  purgeExpiredCocktails();
  const id = Number(request.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    return reply.code(400).send({ error: "Invalid cocktail id" });
  }
  const row = db.prepare("SELECT id FROM cocktails WHERE id=?").get(id);
  if (!row) return reply.code(404).send({ error: "Recipe not found" });
  try {
    const result = await findCocktailImage(id);
    if (result.status === "already_has_image") {
      return reply.code(200).send(result);
    }
    if (result.status === "no_result") {
      return reply.code(200).send(result);
    }
    const cocktail = db.prepare("SELECT * FROM cocktails WHERE id=?").get(id);
    return reply.code(200).send({ ...result, cocktail });
  } catch {
    return reply.code(502).send({ error: "Could not search for a photo" });
  }
});

// Previewing never replaces the saved photo; only explicit Keeper selection does.
app.post<{ Params: { id: string } }>("/api/cocktails/:id/image-options", async (request, reply) => {
  if (requireAdmin(request, reply)) return;
  purgeExpiredCocktails();
  const row = loadCocktailImageRow(Number(request.params.id));
  if (!row) return reply.code(404).send({ error: "Recipe not found" });
  try { return await previewCocktailImages(row); }
  catch { return reply.code(502).send({ error: "Could not search for photos" }); }
});

app.put<{ Params: { id: string }; Body: { image_url?: unknown; expected_image_url?: unknown } }>("/api/cocktails/:id/image", async (request, reply) => {
  if (requireAdmin(request, reply)) return;
  purgeExpiredCocktails();
  const row = loadCocktailImageRow(Number(request.params.id));
  if (!row) return reply.code(404).send({ error: "Recipe not found" });
  const { image_url: requestedImage, expected_image_url: expected } = request.body ?? {};
  if (typeof requestedImage !== "string" || typeof expected !== "string") {
    return reply.code(400).send({ error: "Choose an uploaded or discovered photo" });
  }
  let image = requestedImage.trim();
  if (image) {
    if (/^https?:\/\//i.test(image)) {
      // ImageField intentionally exposes a URL workflow. Localize through the
      // same SSRF/content/size guarded media path before persisting it.
      try {
        image = await resolveCocktailImageSelection(image);
      } catch {
        image = "";
      }
      if (!image) return reply.code(400).send({ error: "Could not download that photo" });
    }
    // Persist only existing shared-media files; empty explicitly removes one.
    if (!/^\/api\/media\/images\/[a-zA-Z0-9_-]+\.(?:jpg|jpeg|png|webp|gif|avif|heic)$/.test(image)
        || !existsSync(join(imagesDir, basename(image)))) {
      return reply.code(400).send({ error: "Choose an uploaded or discovered photo" });
    }
  }
  const changed = db.prepare("UPDATE cocktails SET image_url=? WHERE id=? AND COALESCE(image_url, '')=?")
    .run(image, row.id, expected);
  if (!changed.changes) return reply.code(409).send({ error: "The photo changed. Reopen the recipe before replacing it." });
  return { image_url: image };
});

app.put<{ Params: { id: string }; Body: { bartender_fav?: boolean | number } }>("/api/cocktails/:id", async (request, reply) => {
  if (requireAdmin(request, reply)) return;
  purgeExpiredCocktails();
  const row = db.prepare("SELECT id FROM cocktails WHERE id=?").get(request.params.id);
  if (!row) return reply.code(404).send({ error: "Recipe not found" });
  if (request.body.bartender_fav === undefined) return reply.code(400).send({ error: "Nothing to update" });
  db.prepare("UPDATE cocktails SET bartender_fav=? WHERE id=?").run(request.body.bartender_fav ? 1 : 0, request.params.id);
  return db.prepare("SELECT * FROM cocktails WHERE id=?").get(request.params.id);
});

app.delete<{ Params: { id: string } }>("/api/cocktails/:id", async (request, reply) => {
  if (requireAdmin(request, reply)) return;
  purgeExpiredCocktails();
  const row = db.prepare("SELECT id, collection FROM cocktails WHERE id=?").get(request.params.id) as { id: number; collection: string } | undefined;
  if (!row) return reply.code(404).send({ error: "Recipe not found" });
  if (row.collection !== "Custom Cocktails") return reply.code(403).send({ error: "Only custom recipes can be removed" });
  db.prepare("DELETE FROM cocktails WHERE id=?").run(row.id);
  return reply.code(204).send();
});

async function handleVisionLabel(request: FastifyRequest, reply: FastifyReply) {
  if (requireAdmin(request, reply)) return;
  const file = await request.file();
  if (!file) return reply.code(400).send({ error: "Image required" });
  try {
    const buffer = await file.toBuffer();
    const labeled = await identifyFromLabelImageBuffer(buffer, {
      saveImage: (buf) => {
        try {
          return saveImageBuffer(buf, file.mimetype, file.filename);
        } catch {
          return "";
        }
      },
      visionWithCallLlm: (prompt, imageBase64) => callLlm({
        prompt,
        image: imageBase64,
        validate: validateVisionLabelText
      }),
      log: (message, fields) => {
        if (fields) app.log.info(fields, message);
        else app.log.info(message);
      }
    });
    const params = request.params as { id?: string };
    const query = request.query as { row?: string };
    const queueId = Number(params.id ?? query.row ?? "");
    if (Number.isInteger(queueId) && queueId > 0) {
      const row = applyLabelToImportRow(queueId, labeled.product as Record<string, unknown>, labeled.upc);
      if (!row) return reply.code(404).send({ error: "Import row not found" });
      return {
        source: "label" as const,
        upc: row.upc,
        table: row.table,
        kind: row.kind,
        product: row.product,
        reason: row.reason,
        message: row.message,
        suggestions: labeled.suggestions,
        identification_method: labeled.identification_method,
        barcode_detected: labeled.barcode_detected,
        barcode_format: labeled.barcode_format,
        barcode_value: labeled.barcode_value
      };
    }
    return labeled;
  } catch (error) {
    app.log.error({ error }, "AI vision-label request failed");
    const status = error instanceof AiRequestError ? error.statusCode : 502;
    return reply.code(status).send({ error: error instanceof Error ? error.message : "Could not read that label" });
  }
}

app.post("/api/ai/vision", handleVisionLabel);
app.post("/api/ai/vision-label", handleVisionLabel);
app.post("/api/inventory/import-queue/:id/label", handleVisionLabel);

/* ------------------------- Speakeasy: patrons & votes ----------------------- */

function speakeasyFail(reply: FastifyReply, error: unknown, fallback: string) {
  const status = error instanceof SpeakeasyError ? error.statusCode : 400;
  return reply.code(status).send({ error: error instanceof Error ? error.message : fallback });
}

app.get("/api/patrons", {
  schema: { tags: ["Patrons"], summary: "Regulars leaderboard (top 15 for guests, all for admin)" }
}, async (request) => {
  const admin = isAdmin(request.headers.authorization);
  return { patrons: admin ? listPatronsForKeeper() : listLeaderboard(), admin };
});

app.get<{ Querystring: { date?: string } }>("/api/patrons/visits", {
  schema: { tags: ["Patrons"], summary: "Keeper daily check-in log for a vault day (rolls at 4:00 AM)" }
}, async (request, reply) => {
  if (requireAdmin(request, reply)) return;
  try {
    return listVisitsForVaultDay(request.query?.date);
  } catch (error) {
    return speakeasyFail(reply, error, "Could not load the visit log");
  }
});

app.post<{ Body: { name?: string; nickname?: string; notes?: string; visit_count?: number } }>("/api/patrons", {
  schema: { tags: ["Patrons"], summary: "Add a regular" }
}, async (request, reply) => {
  if (requireAdmin(request, reply)) return;
  try {
    return reply.code(201).send(createPatron(request.body ?? {}));
  } catch (error) {
    return speakeasyFail(reply, error, "Could not add that patron");
  }
});

app.put<{ Params: { id: string }; Body: { nickname?: string; notes?: string; visit_count?: number } }>("/api/patrons/:id", {
  schema: { tags: ["Patrons"], summary: "Update a regular" }
}, async (request, reply) => {
  if (requireAdmin(request, reply)) return;
  try {
    return updatePatron(Number(request.params.id), request.body ?? {});
  } catch (error) {
    return speakeasyFail(reply, error, "Could not update that patron");
  }
});

app.get<{ Params: { id: string } }>("/api/patrons/:id/visits", {
  schema: { tags: ["Patrons"], summary: "Keeper visit history for one regular" }
}, async (request, reply) => {
  if (requireAdmin(request, reply)) return;
  try {
    return getPatronVisitHistory(Number(request.params.id));
  } catch (error) {
    return speakeasyFail(reply, error, "Could not load visit history");
  }
});

app.delete<{ Params: { id: string; visitId: string } }>("/api/patrons/:id/visits/:visitId", {
  schema: { tags: ["Patrons"], summary: "Void one recorded check-in" }
}, async (request, reply) => {
  if (requireAdmin(request, reply)) return;
  try {
    return deletePatronVisit(Number(request.params.id), Number(request.params.visitId));
  } catch (error) {
    return speakeasyFail(reply, error, "Could not remove that visit");
  }
});

app.post<{ Params: { id: string }; Body: { force?: boolean; confirm_duplicate?: boolean } }>(
  "/api/patrons/:id/check-in",
  { schema: { tags: ["Patrons"], summary: "Record a dated check-in (duplicate same vault day needs confirmation)" } },
  async (request, reply) => {
    if (requireAdmin(request, reply)) return;
    try {
      const force = Boolean(request.body?.force || request.body?.confirm_duplicate);
      return checkInPatron(Number(request.params.id), { force });
    } catch (error) {
      return speakeasyFail(reply, error, "Could not log that visit");
    }
  }
);

app.post<{ Params: { id: string }; Body: { force?: boolean; confirm_duplicate?: boolean } }>(
  "/api/patrons/:id/increment",
  { schema: { tags: ["Patrons"], summary: "Log another visit (same as check-in)" } },
  async (request, reply) => {
    if (requireAdmin(request, reply)) return;
    try {
      const force = Boolean(request.body?.force || request.body?.confirm_duplicate);
      return checkInPatron(Number(request.params.id), { force });
    } catch (error) {
      return speakeasyFail(reply, error, "Could not log that visit");
    }
  }
);

app.post<{ Params: { id: string } }>("/api/patrons/:id/decrement", {
  schema: { tags: ["Patrons"], summary: "Reduce legacy (pre-history) visit surplus only" }
}, async (request, reply) => {
  if (requireAdmin(request, reply)) return;
  try {
    return adjustPatronVisits(Number(request.params.id), -1);
  } catch (error) {
    return speakeasyFail(reply, error, "Could not update that visit count");
  }
});

app.delete<{ Params: { id: string } }>("/api/patrons/:id", {
  schema: { tags: ["Patrons"], summary: "Remove a regular" }
}, async (request, reply) => {
  if (requireAdmin(request, reply)) return;
  if (!deletePatron(Number(request.params.id))) return reply.code(404).send({ error: "Patron not found" });
  return reply.code(204).send();
});

app.get<{ Params: { table: string } }>("/api/inventory/:table/daily-votes", {
  schema: { tags: ["Votes"], summary: "Tonight's identity-locked vote tallies" }
}, async (request, reply) => {
  if (!VOTE_TABLES.has(request.params.table)) return reply.code(404).send({ error: "Unknown module" });
  return dailyVoteTallies(request.params.table);
});

app.post<{ Params: { table: string; id: string }; Body: { patron_name?: string; value?: number } }>(
  "/api/inventory/:table/:id/daily-vote",
  { schema: { tags: ["Votes"], summary: "One vote per patron per vault day (rolls at 4:00 AM)" } },
  async (request, reply) => {
    if (!VOTE_TABLES.has(request.params.table)) return reply.code(404).send({ error: "Unknown module" });
    try {
      return castDailyVote(request.params.table, Number(request.params.id), request.body?.patron_name, request.body?.value);
    } catch (error) {
      return speakeasyFail(reply, error, "Could not save that vote");
    }
  }
);

/* ----------------------- Speakeasy: messages & alerts ----------------------- */

app.post<{ Body: { sender_name?: string; contact_info?: string; body?: string } }>("/api/messages", {
  schema: { tags: ["Messages"], summary: "Send the keeper a message from the guest portal" }
}, async (request, reply) => {
  try {
    const vaultUrl = vaultLinkFromRequest({
      configured: process.env.VAULT_PUBLIC_URL,
      protocol: request.protocol,
      host: request.headers.host
    });
    const message = await acceptGuestMessage(request.body ?? {}, {
      pageUrl: relevantPageUrl(request.headers.referer, [request.headers.host, process.env.VAULT_PUBLIC_URL, vaultUrl]),
      vaultUrl,
      logger: {
        info: (fields, message) => request.log.info(fields, message),
        warn: (fields, message) => request.log.warn(fields, message),
        error: (fields, message) => request.log.error(fields, message)
      }
    });
    return reply.code(201).send({ ok: true, id: message.id, created_at: message.created_at });
  } catch (error) {
    return speakeasyFail(reply, error, "Could not send that message");
  }
});

app.get("/api/messages", {
  schema: { tags: ["Messages"], summary: "Inbox with unread count" }
}, async (request, reply) => {
  if (requireAdmin(request, reply)) return;
  return listMessages();
});

app.get("/api/messages/unread", {
  schema: { tags: ["Messages"], summary: "Unread message badge count" }
}, async (request, reply) => {
  if (requireAdmin(request, reply)) return;
  return { unread: unreadMessageCount() };
});

app.put<{ Params: { id: string }; Body: { is_read?: boolean } }>("/api/messages/:id/read", {
  schema: { tags: ["Messages"], summary: "Mark a message read or unread" }
}, async (request, reply) => {
  if (requireAdmin(request, reply)) return;
  try {
    return markMessageRead(Number(request.params.id), request.body?.is_read !== false);
  } catch (error) {
    return speakeasyFail(reply, error, "Could not update that message");
  }
});

app.delete<{ Params: { id: string } }>("/api/messages/:id", {
  schema: { tags: ["Messages"], summary: "Delete a message" }
}, async (request, reply) => {
  if (requireAdmin(request, reply)) return;
  if (!deleteMessage(Number(request.params.id))) return reply.code(404).send({ error: "Message not found" });
  return reply.code(204).send();
});

/* -------------------- Speakeasy: events, subscribers, merch ----------------- */

app.get("/api/events", { schema: { tags: ["Events"], summary: "Upcoming parties and bashes" } }, async (request) => {
  return listEvents(isAdmin(request.headers.authorization));
});

app.get<{ Params: { id: string } }>("/api/events/:id", {
  schema: { tags: ["Events"], summary: "One event (published for guests; drafts for Keepers)" }
}, async (request, reply) => {
  try {
    return getEvent(Number(request.params.id), isAdmin(request.headers.authorization));
  } catch (error) {
    return speakeasyFail(reply, error, "Event not found");
  }
});

app.post<{ Body: Record<string, unknown> }>("/api/events", { schema: { tags: ["Events"], summary: "Add an event" } }, async (request, reply) => {
  if (requireAdmin(request, reply)) return;
  try {
    return reply.code(201).send(createEvent(request.body ?? {}));
  } catch (error) {
    return speakeasyFail(reply, error, "Could not save that event");
  }
});

app.put<{ Params: { id: string }; Body: Record<string, unknown> }>("/api/events/:id", { schema: { tags: ["Events"], summary: "Update an event" } }, async (request, reply) => {
  if (requireAdmin(request, reply)) return;
  try {
    return updateEvent(Number(request.params.id), request.body ?? {});
  } catch (error) {
    return speakeasyFail(reply, error, "Could not update that event");
  }
});

app.delete<{ Params: { id: string } }>("/api/events/:id", { schema: { tags: ["Events"], summary: "Delete an event" } }, async (request, reply) => {
  if (requireAdmin(request, reply)) return;
  if (!deleteEvent(Number(request.params.id))) return reply.code(404).send({ error: "Event not found" });
  return reply.code(204).send();
});

app.get<{ Params: { id: string } }>("/api/events/:id/rsvps", {
  schema: { tags: ["Events"], summary: "Keeper RSVP list for one event" }
}, async (request, reply) => {
  if (requireAdmin(request, reply)) return;
  try {
    return eventRsvpPayload(Number(request.params.id));
  } catch (error) {
    return speakeasyFail(reply, error, "Could not load RSVPs");
  }
});

app.post<{ Params: { id: string }; Body: Record<string, unknown> }>("/api/events/:id/rsvps", {
  schema: { tags: ["Events"], summary: "RSVP to an event (guest website or Keeper manual entry)" }
}, async (request, reply) => {
  const admin = isAdmin(request.headers.authorization);
  const eventId = Number(request.params.id);
  try {
    const rsvp = createEventRsvp(eventId, request.body ?? {}, admin ? "keeper" : "guest");
    if (!admin) {
      try {
        const event = getEvent(eventId, false);
        await notifyOwnersOfWebsiteRsvp(event, rsvp, {
          logger: {
            info: (fields, message) => request.log.info(fields, message),
            warn: (fields, message) => request.log.warn(fields, message),
            error: (fields, message) => request.log.error(fields, message)
          }
        });
      } catch (error) {
        request.log.error({ err: error, eventId, rsvpId: rsvp.id }, "Website RSVP email notification failed");
      }
    }
    if (admin) return reply.code(201).send(rsvp);
    return reply.code(201).send({ ok: true, id: rsvp.id });
  } catch (error) {
    return speakeasyFail(reply, error, "Could not save that RSVP");
  }
});

app.put<{ Params: { eventId: string; rsvpId: string }; Body: Record<string, unknown> }>(
  "/api/events/:eventId/rsvps/:rsvpId",
  { schema: { tags: ["Events"], summary: "Update an RSVP" } },
  async (request, reply) => {
    if (requireAdmin(request, reply)) return;
    try {
      return updateEventRsvp(Number(request.params.eventId), Number(request.params.rsvpId), request.body ?? {});
    } catch (error) {
      return speakeasyFail(reply, error, "Could not update that RSVP");
    }
  }
);

app.delete<{ Params: { eventId: string; rsvpId: string } }>(
  "/api/events/:eventId/rsvps/:rsvpId",
  { schema: { tags: ["Events"], summary: "Delete an RSVP" } },
  async (request, reply) => {
    if (requireAdmin(request, reply)) return;
    try {
      if (!deleteEventRsvp(Number(request.params.eventId), Number(request.params.rsvpId))) {
        return reply.code(404).send({ error: "RSVP not found" });
      }
      return reply.code(204).send();
    } catch (error) {
      return speakeasyFail(reply, error, "Could not remove that RSVP");
    }
  }
);

app.get("/api/event-subscribers", { schema: { tags: ["Events"], summary: "Party invite list" } }, async (request, reply) => {
  if (requireAdmin(request, reply)) return;
  return listEventSubscribers();
});

app.post<{ Body: Record<string, unknown> }>("/api/event-subscribers", {
  schema: { tags: ["Events"], summary: "Join the party invite list" }
}, async (request, reply) => {
  try {
    const subscriber = createEventSubscriber(request.body ?? {});
    return reply.code(201).send({ ok: true, id: subscriber.id });
  } catch (error) {
    return speakeasyFail(reply, error, "Could not add you to the list");
  }
});

app.delete<{ Params: { id: string } }>("/api/event-subscribers/:id", { schema: { tags: ["Events"], summary: "Remove a subscriber" } }, async (request, reply) => {
  if (requireAdmin(request, reply)) return;
  if (!deleteEventSubscriber(Number(request.params.id))) return reply.code(404).send({ error: "Subscriber not found" });
  return reply.code(204).send();
});

app.get("/api/merch", { schema: { tags: ["Merch"], summary: "House merch and swag" } }, async (request) => {
  return listMerch(isAdmin(request.headers.authorization));
});

app.get<{ Params: { id: string } }>("/api/merch/:id", {
  schema: { tags: ["Merch"], summary: "One merch item (available for guests; unavailable for Keepers)" }
}, async (request, reply) => {
  try {
    return getMerch(Number(request.params.id), isAdmin(request.headers.authorization));
  } catch (error) {
    return speakeasyFail(reply, error, "Merch item not found");
  }
});

app.post<{ Body: Record<string, unknown> }>("/api/merch", { schema: { tags: ["Merch"], summary: "Add a merch item" } }, async (request, reply) => {
  if (requireAdmin(request, reply)) return;
  try {
    return reply.code(201).send(createMerch(request.body ?? {}));
  } catch (error) {
    return speakeasyFail(reply, error, "Could not save that item");
  }
});

app.put<{ Params: { id: string }; Body: Record<string, unknown> }>("/api/merch/:id", { schema: { tags: ["Merch"], summary: "Update a merch item" } }, async (request, reply) => {
  if (requireAdmin(request, reply)) return;
  try {
    return updateMerch(Number(request.params.id), request.body ?? {});
  } catch (error) {
    return speakeasyFail(reply, error, "Could not update that item");
  }
});

app.delete<{ Params: { id: string } }>("/api/merch/:id", { schema: { tags: ["Merch"], summary: "Delete a merch item" } }, async (request, reply) => {
  if (requireAdmin(request, reply)) return;
  if (!deleteMerch(Number(request.params.id))) return reply.code(404).send({ error: "Merch item not found" });
  return reply.code(204).send();
});

/* --------------------------------- Meet the crew ---------------------------- */

function staffFail(reply: FastifyReply, error: unknown, fallback: string) {
  if (error instanceof StaffError) return reply.code(error.status).send({ error: error.message });
  app.log.error(error);
  return reply.code(500).send({ error: fallback });
}

app.get("/api/staff", { schema: { tags: ["Crew"], summary: "The crew behind the bar" } }, async () => {
  return { staff: listStaff() };
});

app.post<{ Body: Record<string, unknown> }>("/api/staff", {
  schema: { tags: ["Crew"], summary: "Add a crew member" }
}, async (request, reply) => {
  if (requireAdmin(request, reply)) return;
  try {
    return reply.code(201).send(createStaff(request.body ?? {}));
  } catch (error) {
    return staffFail(reply, error, "Could not save that crew member");
  }
});

app.put<{ Params: { id: string }; Body: Record<string, unknown> }>("/api/staff/:id", {
  schema: { tags: ["Crew"], summary: "Update a crew member" }
}, async (request, reply) => {
  if (requireAdmin(request, reply)) return;
  try {
    return updateStaff(Number(request.params.id), request.body ?? {});
  } catch (error) {
    return staffFail(reply, error, "Could not update that crew member");
  }
});

app.post<{ Params: { id: string; direction: string } }>("/api/staff/:id/move/:direction", {
  schema: { tags: ["Crew"], summary: "Reorder a crew member" }
}, async (request, reply) => {
  if (requireAdmin(request, reply)) return;
  const direction = request.params.direction === "up" ? "up" : "down";
  try {
    return { staff: moveStaff(Number(request.params.id), direction) };
  } catch (error) {
    return staffFail(reply, error, "Could not reorder the crew");
  }
});

app.delete<{ Params: { id: string } }>("/api/staff/:id", {
  schema: { tags: ["Crew"], summary: "Remove a crew member" }
}, async (request, reply) => {
  if (requireAdmin(request, reply)) return;
  try {
    deleteStaff(Number(request.params.id));
    return reply.code(204).send();
  } catch (error) {
    return staffFail(reply, error, "Could not remove that crew member");
  }
});

/* ---------------------------------- Bar gallery ----------------------------- */

/**
 * Effective Keeper upload ceiling, resolved once at boot. Guests always use
 * GUEST_GALLERY_MAX_BYTES; authenticated Keepers get this larger, env-tunable
 * ceiling. A malformed KEEPER_GALLERY_MAX_VIDEO_MB falls back to a sane default,
 * so a bad value can never disable protection.
 */
const keeperGalleryMaxBytes = resolveKeeperGalleryMaxBytes(process.env[KEEPER_GALLERY_MAX_VIDEO_MB_ENV]);

/** Largest request body the upload route accepts, with slack for multipart overhead. */
const galleryUploadBodyLimit = keeperGalleryMaxBytes + 1024 * 1024;

/**
 * Per-media-type upload ceilings for this request. Photos stay at the Guest limit
 * for everyone; only videos get the larger Keeper ceiling. Authorization — not the
 * client, filename, or Content-Length — decides which limits apply.
 */
function galleryUploadLimits(request: FastifyRequest): { imageBytes: number; videoBytes: number; isKeeper: boolean } {
  const isKeeper = isAdmin(request.headers.authorization);
  return {
    imageBytes: GUEST_GALLERY_MAX_BYTES,
    videoBytes: isKeeper ? keeperGalleryMaxBytes : GUEST_GALLERY_MAX_BYTES,
    isKeeper,
  };
}

function galleryFail(reply: FastifyReply, error: unknown, fallback: string) {
  if (error instanceof GalleryError) return reply.code(error.status).send({ error: error.message });
  const message = error instanceof Error ? error.message : fallback;
  if (/file too large|request body|body.*too large|limit/i.test(message)) {
    return reply.code(413).send({ error: "That upload is too large." });
  }
  app.log.error(error);
  return reply.code(500).send({ error: fallback });
}

app.get("/api/gallery/albums", {
  schema: { tags: ["Gallery"], summary: "Gallery albums for parties and nights" }
}, async () => {
  return { albums: listGalleryAlbums() };
});

app.post<{ Body: Record<string, unknown> }>("/api/gallery/albums", {
  schema: { tags: ["Gallery"], summary: "Create a gallery album" }
}, async (request, reply) => {
  if (requireAdmin(request, reply)) return;
  try {
    return reply.code(201).send(createGalleryAlbum(request.body ?? {}));
  } catch (error) {
    return galleryFail(reply, error, "Could not create that album");
  }
});

app.put<{ Params: { id: string }; Body: Record<string, unknown> }>("/api/gallery/albums/:id", {
  schema: { tags: ["Gallery"], summary: "Rename a gallery album" }
}, async (request, reply) => {
  if (requireAdmin(request, reply)) return;
  try {
    return renameGalleryAlbum(Number(request.params.id), request.body ?? {});
  } catch (error) {
    return galleryFail(reply, error, "Could not rename that album");
  }
});

app.delete<{ Params: { id: string } }>("/api/gallery/albums/:id", {
  schema: { tags: ["Gallery"], summary: "Delete a gallery album; media moves to General" }
}, async (request, reply) => {
  if (requireAdmin(request, reply)) return;
  try {
    return deleteGalleryAlbum(Number(request.params.id));
  } catch (error) {
    return galleryFail(reply, error, "Could not delete that album");
  }
});

app.get<{ Querystring: { album_id?: string } }>("/api/gallery", {
  schema: { tags: ["Gallery"], summary: "Photos and clips from the bar" }
}, async (request, reply) => {
  const raw = request.query.album_id;
  if (raw == null || raw === "") return { media: listGallery() };
  const albumId = Number(raw);
  if (!Number.isFinite(albumId)) return { media: listGallery() };
  try {
    return { media: listGallery(albumId), album: getGalleryAlbum(albumId) };
  } catch (error) {
    return galleryFail(reply, error, "Could not load that album");
  }
});

app.get("/api/gallery/config", {
  schema: { tags: ["Gallery"], summary: "Effective gallery upload size limits for the caller" }
}, async (request) => {
  const limits = galleryUploadLimits(request);
  // Only the effective per-type ceilings are exposed — no other server config leaks.
  return {
    image_max_bytes: limits.imageBytes,
    video_max_bytes: limits.videoBytes,
    guest_max_bytes: GUEST_GALLERY_MAX_BYTES,
    is_keeper: limits.isKeeper
  };
});

app.post("/api/gallery/upload", {
  bodyLimit: galleryUploadBodyLimit,
  schema: { tags: ["Gallery"], summary: "Upload a photo or video to the bar gallery" }
}, async (request, reply) => {
  const limits = galleryUploadLimits(request);
  try {
    // The multipart hard cap is the largest allowed type (videos); the per-type
    // ceiling (e.g. the 150 MB photo limit) is enforced after the media type is
    // sniffed. The stream is written straight to a temp file, never buffered.
    const file = await request.file({ limits: { fileSize: Math.max(limits.imageBytes, limits.videoBytes) } });
    if (!file) return reply.code(400).send({ error: "Pick a photo or video first" });
    const field = (key: string) => {
      const entry = file.fields?.[key];
      const single = Array.isArray(entry) ? entry[0] : entry;
      return single && "value" in single ? String(single.value) : "";
    };
    const media = await saveGalleryUploadFromStream({
      stream: file.file,
      limits,
      contentType: file.mimetype,
      originalName: file.filename,
      wasTruncated: () => file.file.truncated,
      // Fields are read after the file stream is drained, when trailing parts are available.
      readFields: () => ({
        caption: field("caption"),
        uploadedBy: field("uploaded_by"),
        albumId: field("album_id")
      })
    });
    return reply.code(201).send(media);
  } catch (error) {
    return galleryFail(reply, error, "Could not save that upload");
  }
});

/**
 * Serves gallery media with byte-range support. iOS Safari refuses to play a video
 * unless the server answers a Range request with 206 and a Content-Range header.
 */
app.get<{ Params: { file: string } }>("/api/media/gallery/:file", {
  schema: { tags: ["Gallery"], summary: "Stream gallery media with range support" }
}, async (request, reply) => {
  let path: string;
  try {
    path = galleryFilePath(basename(request.params.file));
  } catch (error) {
    return galleryFail(reply, error, "Could not read that media");
  }

  const total = statSync(path).size;
  const type = GALLERY_CONTENT_TYPES[extname(path).toLowerCase()] ?? "application/octet-stream";
  const range = /^bytes=(\d*)-(\d*)$/.exec(request.headers.range ?? "");

  if (range) {
    const startRaw = range[1];
    const endRaw = range[2];
    let start = startRaw ? Number(startRaw) : 0;
    let end = endRaw ? Number(endRaw) : total - 1;
    if (!startRaw && endRaw) {
      start = Math.max(0, total - Number(endRaw));
      end = total - 1;
    }
    if (Number.isNaN(start) || Number.isNaN(end) || start > end || start >= total) {
      return reply.code(416).header("content-range", `bytes */${total}`).send();
    }
    end = Math.min(end, total - 1);
    return reply
      .code(206)
      .header("content-range", `bytes ${start}-${end}/${total}`)
      .header("accept-ranges", "bytes")
      .header("content-length", end - start + 1)
      .header("cache-control", "public, max-age=31536000, immutable")
      .type(type)
      .send(createReadStream(path, { start, end }));
  }

  return reply
    .header("accept-ranges", "bytes")
    .header("content-length", total)
    .header("cache-control", "public, max-age=31536000, immutable")
    .type(type)
    .send(createReadStream(path));
});

app.get<{ Params: { file: string } }>("/api/media/gallery/:file/download", {
  schema: { tags: ["Gallery"], summary: "Download gallery media as an attachment" }
}, async (request, reply) => {
  let path: string;
  try {
    path = galleryFilePath(basename(request.params.file));
  } catch (error) {
    return galleryFail(reply, error, "Could not read that media");
  }
  const name = basename(path);
  return reply
    .header("content-disposition", `attachment; filename="smoky-barrel-${name}"`)
    .header("content-length", statSync(path).size)
    .type(GALLERY_CONTENT_TYPES[extname(path).toLowerCase()] ?? "application/octet-stream")
    .send(createReadStream(path));
});

app.delete<{ Params: { id: string } }>("/api/gallery/:id", {
  schema: { tags: ["Gallery"], summary: "Delete a gallery item" }
}, async (request, reply) => {
  if (requireAdmin(request, reply)) return;
  try {
    deleteGalleryMedia(Number(request.params.id));
    return reply.code(204).send();
  } catch (error) {
    return galleryFail(reply, error, "Could not delete that item");
  }
});

app.put<{ Params: { id: string }; Body: { album_id?: number | string } }>("/api/gallery/:id/album", {
  schema: { tags: ["Gallery"], summary: "Move a gallery item to another album" }
}, async (request, reply) => {
  if (requireAdmin(request, reply)) return;
  try {
    const albumId = Number(request.body?.album_id);
    if (!Number.isFinite(albumId) || albumId <= 0) {
      return reply.code(400).send({ error: "Pick an album" });
    }
    return moveGalleryMedia(Number(request.params.id), albumId);
  } catch (error) {
    return galleryFail(reply, error, "Could not move that item");
  }
});

/* --------------------------- Gallery social (PR146) -------------------------- */

/**
 * Server-derived anonymous voter key. The client sends its per-device token
 * (the existing `smokey-voter` id); the stored/compared key is an HMAC of that
 * token plus limited request context and is never returned to the client.
 */
function galleryVoterKey(request: FastifyRequest, deviceToken?: string): string {
  const userAgent = request.headers["user-agent"];
  return deriveGalleryVoterKey(secret, {
    deviceToken,
    ip: request.ip,
    userAgent: typeof userAgent === "string" ? userAgent : ""
  });
}

function gallerySocialFail(reply: FastifyReply, error: unknown, fallback: string) {
  if (error instanceof GallerySocialError) return reply.code(error.status).send({ error: error.message });
  app.log.error(error);
  return reply.code(500).send({ error: fallback });
}

app.get<{ Params: { id: string }; Querystring: { voter?: string } }>("/api/gallery/:id/social", {
  schema: { tags: ["Gallery"], summary: "Comments and vote tally for a gallery item" }
}, async (request, reply) => {
  const mediaId = Number(request.params.id);
  if (!Number.isInteger(mediaId) || mediaId < 1) return reply.code(404).send({ error: "Unknown media" });
  const voterKey = request.query.voter ? galleryVoterKey(request, request.query.voter) : undefined;
  return getGallerySocial(mediaId, voterKey);
});

app.post<{ Params: { id: string }; Body: { body?: string; author?: string } }>("/api/gallery/:id/comments", {
  schema: { tags: ["Gallery"], summary: "Leave a comment on a gallery item" }
}, async (request, reply) => {
  try {
    const comment = addGalleryComment(Number(request.params.id), {
      body: request.body?.body ?? "",
      author: request.body?.author
    });
    return reply.code(201).send(comment);
  } catch (error) {
    return gallerySocialFail(reply, error, "Could not post that comment");
  }
});

app.delete<{ Params: { id: string; commentId: string } }>("/api/gallery/:id/comments/:commentId", {
  schema: { tags: ["Gallery"], summary: "Remove a gallery comment (Keeper)" }
}, async (request, reply) => {
  if (requireAdmin(request, reply)) return;
  const removed = deleteGalleryComment(Number(request.params.id), Number(request.params.commentId));
  if (!removed) return reply.code(404).send({ error: "That comment is already gone" });
  return reply.code(204).send();
});

app.post<{ Params: { id: string }; Body: { value?: number; voter?: string } }>("/api/gallery/:id/vote", {
  schema: { tags: ["Gallery"], summary: "Up or down vote a gallery item" }
}, async (request, reply) => {
  try {
    const voterKey = galleryVoterKey(request, request.body?.voter);
    return castGalleryVote(Number(request.params.id), voterKey, Number(request.body?.value));
  } catch (error) {
    return gallerySocialFail(reply, error, "Could not save that vote");
  }
});

/* ------------------------------ Container reboot ---------------------------- */

app.post("/api/system/restart", {
  schema: { tags: ["System"], summary: "Checkpoint the database and restart the container" }
}, async (request, reply) => {
  if (requireAdmin(request, reply)) return;
  db.pragma("wal_checkpoint(TRUNCATE)");
  app.log.warn("Restart requested from the admin kiosk");
  setTimeout(() => process.exit(0), 500).unref();
  return { ok: true, restarting: true };
});

app.get("/api/admin/build", {
  schema: { tags: ["System"], summary: "Keeper build/version identifier" }
}, async (request, reply) => {
  if (requireAdmin(request, reply)) return;
  return getBuildInfo(process.env);
});

app.get("/api/settings", async (request, reply) => {
  if (requireAdmin(request, reply)) return;
  const rows = db.prepare("SELECT key,value,updated_at FROM settings WHERE key NOT IN ('pinHash','sessionSecret')").all();
  const settings = Object.fromEntries((rows as Array<{key:string;value:string}>).map((r) => [r.key, r.value]));
  delete settings.aiApiKey;
  delete settings.sessionSecret;
  delete settings.aiProvider;
  delete settings.aiBaseUrl;
  delete settings.aiModel;
  settings.keeperName = keeperName();
  return {
    ...settings,
    brewfatherConfigured: isBrewfatherConfigured(),
    taplistIoConfigured: isTaplistIoConfigured(),
    enabledTabs: parseEnabledTabs(settings.enabled_tabs),
    unreadMessages: unreadMessageCount()
  };
});

app.put<{ Body: Record<string, string> }>("/api/settings", async (request, reply) => {
  if (requireAdmin(request, reply)) return;
  const allowed = new Set([
    "theme","restockPackagedBelow","restockSpiritFill","restockWineBelow","keeperName",
    ...PUBLIC_SETTING_KEYS, "discord_webhook_url"
  ]);
  for (const [key, value] of Object.entries(request.body)) {
    if (!allowed.has(key)) continue;
    if (key === "keeperName") {
      setSetting(key, clipKeeperName(value).slice(0, MAX_KEEPER_NAME) || DEFAULT_KEEPER_NAME);
      continue;
    }
    if (key === "enabled_tabs") {
      setSetting(key, serializeEnabledTabs(parseEnabledTabs(String(value))));
      continue;
    }
    if (key === "tab_order") {
      // Accepts either a JSON string or an already-parsed array from the kiosk.
      const incoming: unknown = value;
      const raw = Array.isArray(incoming) ? JSON.stringify(incoming) : String(value);
      setSetting(key, JSON.stringify(parseTabOrder(raw)));
      continue;
    }
    if (key === "guest_bartender_enabled") {
      setSetting(key, String(value) === "1" || String(value) === "true" ? "1" : "0");
      continue;
    }
    if (key === HOMEPAGE_MESSAGE_KEY) {
      setSetting(key, sanitizeHomepageMessage(value));
      continue;
    }
    if (key === HOMEPAGE_MESSAGE_ENABLED_KEY) {
      setSetting(key, normalizeHomepageMessageEnabled(value));
      continue;
    }
    if (key.startsWith("restock")) {
      const parsed = parseRestockThresholds({ [key]: String(value) });
      const stored = key === "restockPackagedBelow" ? parsed.packagedBelow : key === "restockSpiritFill" ? parsed.spiritFill : parsed.wineBelow;
      setSetting(key, String(stored));
      continue;
    }
    setSetting(key, String(value));
  }
  return { ok: true };
});

app.get<{ Querystring: { format?: string; table?: string } }>("/api/export", async (request, reply) => {
  if (requireAdmin(request, reply)) return;
  setSetting("lastBackupDownload", new Date().toISOString());
  purgeExpiredCocktails();
  if (request.query.format === "db") {
    db.pragma("wal_checkpoint(TRUNCATE)");
    return reply.header("content-disposition", 'attachment; filename="smokeyvault.db"').type("application/octet-stream").send(createReadStream(dbPath));
  }
  const exportTables = request.query.table && publicTables.has(request.query.table) ? [request.query.table] : [...publicTables];
  const payload = Object.fromEntries(exportTables.map((table) => [
    table,
    table === "cocktails" ? listActiveCocktails() : db.prepare(`SELECT * FROM ${table}`).all()
  ]));
  if (request.query.format === "csv" && request.query.table) {
    const rows = payload[request.query.table] as Record<string, unknown>[];
    const headers = rows[0] ? Object.keys(rows[0]) : tableFields[request.query.table] ?? [];
    const csv = [headers.join(","), ...rows.map((r) => headers.map((h) => `"${String(r[h] ?? "").replaceAll('"','""')}"`).join(","))].join("\n");
    return reply.header("content-disposition", `attachment; filename="${request.query.table}.csv"`).type("text/csv").send(csv);
  }
  return reply.header("content-disposition", 'attachment; filename="smokeyvault.json"').send(payload);
});

app.post("/api/backups/snapshot", async (request, reply) => {
  if (requireAdmin(request, reply)) return;
  return { file: basename(createBackup()) };
});

/** When set (HTTP inject tests), skip listen + background timers so suites can import the app. */
const skipListen = /^(1|true|yes)$/i.test(process.env.SMOKEY_TEST_NO_LISTEN?.trim() ?? "");

if (!skipListen) {
  setTimeout(() => { try { createBackup(); } catch (error) { app.log.error(error); } }, 5000);
  setInterval(() => { try { createBackup(); } catch (error) { app.log.error(error); } }, 24 * 60 * 60_000).unref();

  setInterval(() => {
    flushDiscordAlerts()
      .then((sent) => { if (sent) app.log.info({ sent }, "Announced unanswered guest messages on Discord"); })
      .catch((error) => app.log.error({ error }, "Discord message alert failed"));
  }, DISCORD_ALERT_INTERVAL_MS).unref();
}

const root = resolve(dirname(fileURLToPath(import.meta.url)), "../client/dist");
if (existsSync(root)) {
  await app.register(fastifyStatic, { root });
  app.setNotFoundHandler((request, reply) => {
    if (request.url.startsWith("/api/")) return reply.code(404).send({ error: "Not found" });
    return reply.type("text/html").send(readFileSync(join(root, "index.html")));
  });
}

if (resolvedSecret.source === "generated") {
  app.log.warn("SESSION_SECRET was empty or a placeholder; generated a random secret and stored it in the vault database");
} else if (resolvedSecret.source === "stored") {
  app.log.info("Using session secret stored in the vault database");
}

const bootAi = resolveAiConfig();
const bootRuntime = describeAiRuntime(process.env, {
  aiProvider: getSetting("aiProvider"),
  aiApiKey: getSetting("aiApiKey"),
  aiModel: getSetting("aiModel")
});
if (bootAi.keyFromEnvironment) {
  app.log.info({ provider: bootAi.provider, model: bootAi.model, baseUrl: bootAi.baseUrl, key: maskSecret(bootAi.key) }, "[AI] Environment AI key detected");
} else {
  app.log.info({ detected: false, provider: bootAi.provider, model: bootAi.model, baseUrl: bootAi.baseUrl }, "[AI] No environment AI key detected; using SQLite settings or keyless Ollama");
}
const bootFallbacks = buildAiFailoverChain(bootAi, process.env).slice(1);
app.log.info(
  {
    primary: `${bootRuntime.primary.provider}:${bootRuntime.primary.model}`,
    fallbackProviderEnv: bootRuntime.fallbackProviderEnv,
    fallbacks: bootFallbacks.map((config) => `${config.provider}:${config.model}`)
  },
  bootFallbacks.length
    ? `[AI] primary provider=${bootRuntime.primary.provider} fallback armed`
    : `[AI] primary provider=${bootRuntime.primary.provider} no fallback`
);
app.log.info({ configured: isBrewfatherConfigured() }, "Brewfather batch sync");
app.log.info({ configured: isTaplistIoConfigured() }, "Taplist.io tap sync");
if (isTaplistIoConfigured() && process.env.SMOKEY_TEST_NO_LISTEN !== "1") {
  void syncTapsFromTaplistIo({ force: false }).catch((error) => {
    app.log.warn({ error }, "Initial Taplist.io tap sync failed");
  });
}

try {
  const govHealth = getGovernmentCatalogHealth();
  app.log.info(
    governmentCatalogHealthLogFields(govHealth),
    "Government catalog health"
  );
} catch (error) {
  app.log.warn({ error }, "Government catalog health probe failed");
}

if (!skipListen) {
  try {
    startEnrichmentWorker({
      idleMs: 2_000,
      logger: {
        info: (obj, msg) => app.log.info(obj, msg),
        warn: (obj, msg) => app.log.warn(obj, msg),
        error: (obj, msg) => app.log.error(obj, msg)
      }
    });
    app.log.info({ counts: enrichmentJobCounts() }, "Background metadata enrichment worker armed");
  } catch (error) {
    app.log.error({ error }, "Failed to start enrichment worker");
  }

  await app.listen({ port: Number(process.env.PORT ?? 8080), host: "0.0.0.0" });

  void backfillMissingGalleryPosters({
    limit: 40,
    log: (message) => app.log.warn(message),
  })
    .then((result) => {
      if (result.attempted > 0) {
        app.log.info(result, "Gallery video poster backfill finished");
      }
    })
    .catch((error) => app.log.warn({ error }, "Gallery video poster backfill failed"));

  // Bounded, fill-missing photo backfill for built-in cocktails (PR145). Reuses the
  // safe per-cocktail discovery; a small batch per boot gradually fills the catalog
  // without overwriting Keeper/custom images or blocking startup.
  void backfillMissingCocktailImages({
    limit: 6,
    log: (message) => app.log.warn(message),
  })
    .then((result) => {
      if (result.updated > 0) {
        app.log.info(result, "Cocktail photo backfill finished");
      }
    })
    .catch((error) => app.log.warn({ error }, "Cocktail photo backfill failed"));
}

export { app, secret as sessionSecret, token as createTestAdminToken };
