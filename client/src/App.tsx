import { CocktailPhoto } from "./CocktailPhoto";
import { useCallback, useContext, useEffect, useMemo, useRef, useState, createContext, type ClipboardEvent, type FormEvent, type ReactNode, type RefObject } from "react";
import {
  ArrowLeft, Beer, BottleWine as Bottle, CalendarDays, Camera, ChevronDown, ChevronRight, ChevronUp, CircleAlert, Copy, Database, ExternalLink, FlaskConical, GlassWater, Grape, HandCoins, LayoutDashboard,
  Library, Link, LoaderCircle, Lock, LockOpen, Mail, Menu, Moon, Plus, Power, RefreshCw, Save, ScanBarcode, Search, Settings, Share2, Shirt, ShoppingBag, Shuffle, Sparkles, Star, Sun, ThumbsUp, Trash2, Upload, Users, Wine, X, ClipboardPaste
} from "lucide-react";
import { api, ApiError, clearToken, downloadExport, Item, onKeeperAuthRejected, setToken, tokenExists, UNREACHABLE_STATUS } from "./api";
import {
  GUEST_HIDDEN_PAGES,
  GUEST_LANDING_CANDIDATES,
  includeModuleInCollectionNav,
  firstEnabledPage,
  landingFeedbackCtaEnabled,
  navLabel,
  destinationTitle,
  notInPrimaryNav,
  pageEnabled,
  selectPrimaryNav,
  shouldShowMoreNav,
  sortKeeperOperations,
  tabRank
} from "./shell-nav";
import { ImageField } from "./ImageField";
import { BottleSuggest, hitFitsModule, type BottleSearchHit } from "./BottleSuggest";
import { GuestReviews } from "./GuestReviews";
import { EnrichmentPanel, ENRICHMENT_MODULES } from "./EnrichmentPanel";
import { CommercialTapEnrichmentPanel } from "./CommercialTapEnrichmentPanel";
import { SpiritInventoryCard, TapInventoryCard } from "./TapSpiritInventoryCard";
import { SpiritShelfSkeleton } from "./SpiritShelfSkeleton";
import { inventoryViewState } from "./inventory-view-state";
import { BottlePublicContent, TastingProfileView } from "./BottlePublicContent";
import { useFormDraft } from "./useFormDraft";
import { useTransientNotice } from "./useTransientNotice";
import { BottleVotes, scoreLabel, voterId } from "./BottleVotes";
import { SbMark } from "./SbMark";
import { SmokeyBarrelWordmark } from "./SmokeyBarrelWordmark";
import { HopFiligree } from "./HopFiligree";
import { MISSING_ONE_HINT, temporaryCocktailLabel } from "./cocktail-card";
import { emptyMixologistView, MIXOLOGIST_REFINEMENTS, mixologistActionsLocked, mixologistGenerateBody, mixologistRefineBody, mixologistRetryBody, reduceMixologist, type MixologistRecipe } from "./mixologist-retry";
import { OverviewStats } from "./OverviewStats";
import {
  coerceSpiritFlavorSelection,
  resolveSpiritDisplayFlavors,
  spiritFlavorFacetOptions
} from "./spirit-flavors";
import { bottleSearchHaystack, matchesBottleSearch, shelfItemMatchesAvailability, spiritIsAvailable } from "./spirit-search";
import {
  guestSpiritAvailabilityLabel,
  guestTapAvailabilityLabel,
  readAvailabilityPct,
  spiritGaugePct,
  tapGaugeForDisplay
} from "./guestAvailability";
import {
  THEME_NAMES,
  applyTheme,
  cycleTheme,
  storedTheme,
  themeLabel,
  themeToggleLabel,
  type ThemeName
} from "./theme";
import {
  BASE_INGREDIENTS, BEER_STYLES, BEER_VESSELS, BREW_FLAVOR_OPTIONS, DEFAULT_KEG_L, FLAVOR_OPTIONS, HOP_OPTIONS,
  KEG_REMAINING_STOPS, KEG_SIZES, PACK_COUNT_STOPS, SPARKLING_STYLES, SPIRIT_FAMILIES, SPIRIT_TYPES, WINE_FAMILIES,
  BREW_STATUSES, defaultSweetnessForWine, inferProductTable, inferWineFamilyAndStyle, kegFillPercent, kegSizeLabel,
  migrateWineSweetnessValue, nearestKegStop, parseList, parseTagInput, pintsRemaining, pourPint,
  remainingFromPercent, serializeList, wineKindLabel, wineSweetnessStops, brewToTap,
  TAP_COUNT, emptyTapBeerFields, firstEmptyTapNumber, isTapEmpty, tapTitle,
  brewAbv, compareBrews, formatAbv, formatGravity, nextBrewStatus, normalizeBrewStatus,
  onTapLabel, parseGravity, tapsForBatch, compareBottleCollectionByName, drinkOnePackaged, normalizeBeerVessel,
  packagedCount, packagedStockLabel, FILL_STOPS, fillStopLabel, isSpiritEmpty, isZeroStockShelfItem,
  nearestFillStop, openNextSpirit, pourSpirit, spiritStock, spiritStockLabel,
  spiritFamilyFromLabel,
  SEASONS, collectionGroup, compareCocktails, currentSeason, findRecipesForBottle, guestSafeRecipe, moduleSupportsFindDrink, recipeIngredientMatchesBottle, shelfBottleFromItem, shelfKindForModule,
  overviewGreeting, type OverviewSnapshot, type OverviewPour, type RestockItem, type RestockThresholds,
  DEFAULT_HOMEPAGE_MESSAGE, MAX_HOMEPAGE_MESSAGE, publishedHomepageMessage, sanitizeHomepageMessage,
  parseRestockThresholds, RESTOCK_PACKAGED_STOPS, RESTOCK_WINE_STOPS, MAX_WANTED_NAME, MAX_WANTED_NOTE,
  formatRestockShare, extractSharedRecipeUrl, type WantedLabel,
  type NextBoards, type NextItem, type NextKind, MAX_NEXT_NAME,
  DEFAULT_KEEPER_NAME, MAX_KEEPER_NAME, clipKeeperName, wineBodyLabel, wineBodyValue, wineDrinkByOverdue, WINE_BODY_STOPS,
  AI_MIXOLOGIST_TIMEOUT_MS, BLOCKED_RIBBON_LABEL, DEFAULT_ENABLED_TABS, KIOSK_IDLE_MS,
  TAB_KEYS, parseEnabledTabs, parseTabOrder, serializeEnabledTabs, serializeTabOrder,
  mixologistFailureMessage, mixologistLoadingStep, MIXOLOGIST_LOADING_STEP_MS,
  type EnabledTabs, type SubstituteOption, type TabKey,
  LOOKUP_SOURCE_LABELS, missMessage, type LookupSource,
  displayCanonicalFamily, displayCanonicalType, stripPackageTokensFromName,
  normalizeCanonicalAbv, normalizeCanonicalVolumeMl
} from "./catalog";
import { Scanner, ScanResult, ScanReviewOutcome } from "./Scanner";
import { ImportReview } from "./ImportReview";
import { BreweryLab } from "./BreweryLab";
import { BrewRecipeBuilder } from "./BrewRecipeBuilder";
import { BREW_SHEET_NAV_LABEL, BREW_SHEET_PAGE_ID } from "./brew-sheet-page";
import { ContactModal, GuestFooter } from "./ContactModal";
import { EventsPage } from "./EventsPage";
import { parseEventIdFromSearch, syncEventDeepLinkUrl } from "./event-deep-link";
import { GalleryPage } from "./GalleryPage";
import { MerchPage } from "./MerchPage";
import { parseMerchIdFromSearch, syncMerchDeepLinkUrl } from "./merch-deep-link";
import { MessagesInbox } from "./MessagesInbox";
import { PatronsPage } from "./PatronsPage";
import { StaffPage } from "./StaffPage";
import { SubstitutesDrawer, type SubstituteGroup } from "./SubstitutesDrawer";
import { TipJarPage } from "./TipJarPage";
import { CocktailCard } from "./CocktailCard";
import { CocktailRecipeInstructions } from "./CocktailRecipeInstructions";
import { cocktailMethodSummary } from "./cocktail-instructions";
import { canFindCocktailPhoto, cocktailImageDiscoveryDiagnosticLines, cocktailImageDiscoveryMessage, type CocktailImageDiscoveryDiagnosticsView } from "./cocktail-image-ui";
import { EnrichmentMaintenance } from "./EnrichmentMaintenance";
import { EnrichmentServicesHealth } from "./EnrichmentServicesHealth";
import { InventoryCleanupPreview } from "./InventoryCleanupPreview";
import { InventoryRecountCard } from "./InventoryRecountCard";
import { ScanSession, ScanSessionSummary } from "./ScanSession";
import {
  consumeBluetoothKeyEvent,
  createBluetoothWedgeState,
  isEditableTarget,
  saveScanInputMode
} from "./bluetooth-scanner";
import {
  type ShelfSessionMode,
  scanTabSurface
} from "./scan-session-nav";
import {
  pushBottleDetailHistory,
  resolveDetailBackTarget,
  shouldCloseDetailOnPopState,
  syncHistoryAfterClosingDetail
} from "./bottle-detail-nav";
type Field = { key: string; label: string; type?: string; options?: string[] };
type Module = {
  id: string; label: string; singular: string; icon: typeof Bottle; title: string; subtitle: string;
  fields: Field[]; primary: string; secondary: string; makerKey: string; kindKey: string;
};

const beerFields: Field[] = [
  { key:"style",label:"Style",options:BEER_STYLES },
  { key:"base_ingredient",label:"Base / grain",options:BASE_INGREDIENTS },
  { key:"tasting_notes",label:"Tasting notes",type:"tasting" },
  { key:"flavors",label:"Flavors",type:"flavors" },
  { key:"tags",label:"Tags",type:"tags" }
];

const modules: Module[] = [
  { id: "spirits", label: "Spirits & Mixers", singular: "Bottle", icon: Bottle, title: "The Bottle Library", subtitle: "Spirits, liqueurs, bitters, and every essential mixer.", primary: "name", secondary: "brand", makerKey: "brand", kindKey: "category", fields: [
    { key:"name",label:"Name" },{ key:"brand",label:"Brand / maker" },{ key:"category",label:"Family",options:SPIRIT_FAMILIES },
    { key:"sub_category",label:"Type" },{ key:"base_ingredient",label:"Base / grain",options:BASE_INGREDIENTS },
    { key:"abv",label:"ABV %",type:"number" },{ key:"volume_ml",label:"Volume (ml)",type:"number" },{ key:"fill_level",label:"Fill",type:"fillLevel" },
    { key:"purchase_date",label:"Purchase date",type:"date" },{ key:"opened_date",label:"Date opened",type:"date" },{ key:"shelf_location",label:"Shelf location" },{ key:"upc",label:"UPC" },
    { key:"stock_count",label:"Bottles",type:"spiritStock" },{ key:"image_url",label:"Photo",type:"image" },
    { key:"notes",label:"Cellar notes",type:"textarea" },{ key:"tasting_notes",label:"Tasting notes",type:"tasting" },
    { key:"flavors",label:"Flavors",type:"flavors" },{ key:"tags",label:"Tags",type:"tags" }
  ]},
  { id: "taps", label: "Draft Taps", singular: "Tap", icon: Beer, title: "On Tap", subtitle: "Seven handles. Empty taps show None until something is pouring.", primary: "brewery_batch", secondary: "style", makerKey: "maker", kindKey: "style", fields: [
    {key:"tap_number",label:"Tap #",type:"tapNumber"},{key:"maker",label:"Brewery / maker"},{key:"brewery_batch",label:"Beer / batch"},
    {key:"keg_size_l",label:"Keg size",type:"kegSize"},{key:"source_type",label:"Source",options:["Commercial","Homebrew"]},
    {key:"abv",label:"ABV %",type:"number"},{key:"ibu",label:"IBU",type:"number"},{key:"tapped_date",label:"Date tapped",type:"date"},
    {key:"remaining_l",label:"Keg remaining",type:"kegRemaining"},
    {key:"image_url",label:"Photo",type:"image"},
    ...beerFields, {key:"notes",label:"Cellar notes",type:"textarea"}
  ]},
  { id: "brews", label: "Homebrew Log", singular: "Batch", icon: FlaskConical, title: "Homebrew Log", subtitle: "Plan batches and follow fermentation through the cellar.", primary: "batch_name", secondary: "style", makerKey: "maker", kindKey: "style", fields: [
    {key:"batch_name",label:"Batch name"},{key:"display_name",label:"Guest display name"},
    {key:"maker",label:"Brewery / maker"},
    {key:"brew_date",label:"Brew date",type:"date"},{key:"status",label:"Status",type:"brewStatus"},
    {key:"style",label:"Style",options:BEER_STYLES},{key:"base_ingredient",label:"Base / grain",options:BASE_INGREDIENTS},
    {key:"hops",label:"Hops used",type:"hops"},
    {key:"target_og",label:"Target OG",type:"gravity"},{key:"target_fg",label:"Target FG",type:"gravity"},
    {key:"measured_og",label:"Measured OG",type:"gravity"},{key:"measured_fg",label:"Measured FG",type:"gravity"},
    {key:"calculated_abv",label:"Calculated ABV %",type:"brewAbv"},
    {key:"flavors",label:"Flavor profile",type:"flavors"},
    {key:"guest_description",label:"About this beer",type:"textarea"},
    {key:"tasting_notes",label:"Tasting notes",type:"tasting"},
    {key:"schedule",label:"Dry hop / adjunct schedule",type:"textarea"},
    {key:"image_url",label:"Photo",type:"image"},
    {key:"tags",label:"Tags",type:"tags"},
    {key:"notes",label:"Brew notes",type:"textarea"}
  ]},
  { id: "packaged_beer", label: "Packaged Beer", singular: "Beer", icon: Beer, title: "Packaged Beer", subtitle: "The cold-room count for cans and bottles.", primary: "name", secondary: "brewery", makerKey: "brewery", kindKey: "style", fields: [
    {key:"brewery",label:"Brewery / maker"},{key:"name",label:"Name"},
    {key:"vessel",label:"Can or bottle",options:[...BEER_VESSELS]},
    {key:"count",label:"In the cold room",type:"packagedCount"},
    {key:"pack_date",label:"Pack date",type:"date"},{key:"abv",label:"ABV %",type:"number"},{key:"upc",label:"UPC"},{key:"image_url",label:"Photo",type:"image"},
    ...beerFields, {key:"notes",label:"Cellar notes",type:"textarea"}
  ]},
  { id: "wines", label: "Wine Cellar", singular: "Wine", icon: Grape, title: "The Wine Cellar", subtitle: "Track bottles, vintages, pairings, and what's on the shelf.", primary: "name", secondary: "producer", makerKey: "producer", kindKey: "type", fields: [
    {key:"producer",label:"Producer / maker"},{key:"name",label:"Wine name"},{key:"varietal",label:"Varietal"},{key:"vintage",label:"Vintage",type:"number"},
    {key:"type",label:"Family",options:[...WINE_FAMILIES]},{key:"style",label:"Sparkling style",options:[...SPARKLING_STYLES]},
    {key:"base_ingredient",label:"Base / fruit",options:BASE_INGREDIENTS},{key:"region",label:"Region"},
    {key:"sweetness",label:"Sweetness",type:"wineSweetness"},{key:"body",label:"Body",type:"wineBody"},
    {key:"bottle_count",label:"Bottle count",type:"number"},{key:"drink_by_date",label:"Drink by",type:"date"},{key:"pairings",label:"Pairings"},{key:"upc",label:"UPC"},{key:"image_url",label:"Photo",type:"image"},
    {key:"notes",label:"Cellar notes",type:"textarea"},{key:"tasting_notes",label:"Tasting notes",type:"tasting"},
    {key:"flavors",label:"Flavors",type:"flavors"},{key:"tags",label:"Tags",type:"tags"}
  ]}
];

function useMediaQuery(query: string) {
  const [matches, setMatches] = useState(() =>
    typeof window !== "undefined" ? window.matchMedia(query).matches : false
  );
  useEffect(() => {
    const media = window.matchMedia(query);
    const onChange = () => setMatches(media.matches);
    onChange();
    media.addEventListener("change", onChange);
    return () => media.removeEventListener("change", onChange);
  }, [query]);
  return matches;
}

type ScanModuleId = "spirits" | "packaged_beer" | "wines";
type ScanDraft = {
  moduleId: ScanModuleId;
  values: Record<string, unknown>;
  key: number;
  mode: "view" | "edit" | "create";
  source?: LookupSource;
};

function itemId(values: Record<string, unknown> | undefined) {
  const id = Number(values?.id);
  return Number.isFinite(id) && id > 0 ? id : 0;
}

function scannedInventoryDraft(result: ScanResult): ScanDraft {
  const product = result.product ?? {};
  const text = (...keys:string[]) => keys.map((key)=>product[key]).find((value)=>typeof value==="string"&&value.trim()) as string|undefined;
  const categories = text("categories","category") ?? "";
  const productType = text("product_type") ?? "";
  const rawAbv = product.abv ?? product.alcohol_100g ?? (product.nutriments as Record<string,unknown>|undefined)?.alcohol_100g;
  const abv = normalizeCanonicalAbv(
    typeof rawAbv==="number" ? rawAbv : Number.parseFloat(String(rawAbv??"")),
    { productType: productType || undefined }
  );
  const nameRaw = text("product_name","product_name_en","name") ?? "";
  const name = stripPackageTokensFromName(nameRaw) || nameRaw;
  const brand = text("brands","brand","producer","brewery") ?? "";
  const upc = result.upc ?? text("code","upc") ?? "";
  const image = text("image_front_url","image_url") ?? "";
  const notes = text("notes") ?? "";
  const volume = normalizeCanonicalVolumeMl(
    typeof product.volume_ml === "number" ? product.volume_ml : Number.parseFloat(String(product.volume_ml ?? ""))
  ) ?? 750;
  const moduleId = result.table === "packaged_beer" || result.table === "wines" || result.table === "spirits"
    ? result.table
    : inferProductTable({ name, category: categories, product_type: productType, brand });
  if (moduleId === "packaged_beer") {
    return {
      moduleId: "packaged_beer",
      key: Date.now(),
      mode: "create",
      source: result.source,
      values: { name, brewery: brand, style: categories.split(",")[0] ?? "", abv: abv ?? 0, count: 1, vessel: /bottle/i.test(`${categories} ${productType} ${name}`) ? "Bottle" : "Can", upc, image_url: image }
    };
  }
  if (moduleId === "wines") {
    const inferred = inferWineFamilyAndStyle(`${name} ${brand} ${categories} ${productType}`);
    return {
      moduleId: "wines",
      key: Date.now(),
      mode: "create",
      source: result.source,
      values: {
        name,
        producer: brand,
        varietal: categories.split(",")[0] ?? "",
        type: inferred.type,
        style: inferred.style,
        sweetness: defaultSweetnessForWine(inferred.type, inferred.style),
        region: text("origin") ?? "",
        bottle_count: 1,
        notes,
        upc,
        image_url: image
      }
    };
  }
  const mapped = spiritFamilyFromLabel(categories, text("sub_category","derived_subcategory") ?? "");
  return {
    moduleId: "spirits",
    key: Date.now(),
    mode: "create",
    source: result.source,
    values: {
      name,
      brand,
      category: mapped.family,
      sub_category: mapped.type,
      abv,
      upc,
      image_url: image,
      stock_count: Number(product.stock_count ?? product.bottle_count ?? 1) || 1,
      fill_level: Number(product.fill_level ?? product.fill_level_percent ?? 100) || 100,
      volume_ml: volume,
      notes
    }
  };
}

function mapDraftToModule(module: Module, draft: ScanDraft) {
  if (module.id === "taps") {
    return {
      maker: draft.values.brewery ?? draft.values.brand ?? draft.values.maker ?? "",
      brewery_batch: draft.values.name ?? draft.values.batch_name ?? "",
      style: draft.values.style ?? "",
      abv: draft.values.abv ?? draft.values.calculated_abv ?? 0,
      image_url: draft.values.image_url ?? "",
      source_type: draft.values.source_type ?? "Commercial"
    };
  }
  if (module.id === "brews") {
    return {
      maker: draft.values.brewery ?? draft.values.brand ?? draft.values.maker ?? "",
      batch_name: draft.values.name ?? draft.values.batch_name ?? "",
      style: draft.values.style ?? "",
      calculated_abv: draft.values.abv ?? draft.values.calculated_abv ?? 0,
      image_url: draft.values.image_url ?? "",
      tasting_notes: draft.values.tasting_notes ?? "",
      status: "Planned"
    };
  }
  return draft.values;
}

function brewAbvDisplay(item: Record<string, unknown>): string {
  return formatAbv(brewAbv(item) ?? item.calculated_abv ?? item.abv);
}

function findBeerLabel(moduleId: string) {
  return moduleId === "taps" || moduleId === "brews" || moduleId === "packaged_beer" ? "Find beer" : "Find bottle";
}

type HouseInfo = {
  keeperName: string;
  defaultPinHint: boolean;
  brewfatherConfigured: boolean;
  taplistIoConfigured: boolean;
  colaConfigured: boolean;
  aiConfigured: boolean;
  enabledTabs: EnabledTabs;
  settings: Record<string, string>;
};
const EMPTY_HOUSE: HouseInfo = {
  keeperName: DEFAULT_KEEPER_NAME,
  defaultPinHint: false,
  brewfatherConfigured: false,
  taplistIoConfigured: false,
  colaConfigured: false,
  aiConfigured: false,
  enabledTabs: DEFAULT_ENABLED_TABS,
  settings: {}
};
const HouseContext = createContext<HouseInfo>(EMPTY_HOUSE);
function useHouse() {
  return useContext(HouseContext);
}

/** Guest-facing names for the tab switches in Settings. */
const TAB_LABELS: Record<TabKey, string> = {
  overview: "Overview",
  cocktails: "Cocktails",
  cellar: "Spirits & wine",
  brewery: "Brewery Lab",
  patrons: "Regulars",
  staff: "Meet the Crew",
  gallery: "Bar Gallery",
  events: "Events & Parties",
  tipjar: "Tip Jar",
  merch: "Merch",
  whatsnext: "Give us your 2 cents"
};

function scanProductName(result: ScanResult) {
  const product = result.product ?? {};
  return String(product.name ?? product.product_name ?? product.product_name_en ?? "").trim();
}

async function resolveSuggestion(module: Module, hit: BottleSearchHit, upc = "") {
  if (hit.table === "brews") {
    return module.id === "taps" ? brewToTap(hit.product) : {
      maker: hit.product.maker ?? "",
      batch_name: hit.product.batch_name ?? hit.product.name ?? "",
      style: hit.product.style ?? "",
      calculated_abv: hit.product.calculated_abv ?? hit.product.abv ?? 0,
      image_url: hit.product.image_url ?? ""
    };
  }
  let product = hit.product;
  if (hit.source === "cola_cloud" && hit.ttb_id) {
    const qs = upc ? `?upc=${encodeURIComponent(upc)}` : "";
    const enriched = await api<ScanResult>(`/cola/enrich/${encodeURIComponent(hit.ttb_id)}${qs}`);
    if (enriched.product) product = enriched.product;
  }
  const source = hit.source === "vault"
    ? "vault"
    : hit.source === "catalog_beer" || hit.source === "beer_cache"
      ? "catalog_beer"
      : "cola_cloud";
  const draft = scannedInventoryDraft({
    source,
    table: hit.table,
    upc: upc || String(product.upc ?? ""),
    product
  });
  const mapped = mapDraftToModule(module, draft);
  const values = upc ? { ...mapped, upc } : mapped;
  if (upc && (hit.source === "catalog_beer" || hit.source === "beer_cache") && module.id === "packaged_beer") {
    try {
      await api("/beer/remember", { method: "POST", body: JSON.stringify({ upc, hit }) });
    } catch {
      // Still open the form; the UPC can be saved from the form later.
    }
  }
  return values;
}

export default function App() {
  const [page, setPage] = useState(() => (
    parseEventIdFromSearch(typeof window !== "undefined" ? window.location.search : "") != null
      ? "events"
      : "dashboard"
  ));
  const [cocktailFocus, setCocktailFocus] = useState<"mixologist" | null>(null);
  const [admin, setAdmin] = useState(tokenExists());
  const [moreSheet, setMoreSheet] = useState(false);
  const [navHint, setNavHint] = useState(() => !localStorage.getItem("smokey-nav-hint-dismissed"));
  const compactNav = useMediaQuery("(max-width: 1050px)");
  const portraitNav = useMediaQuery("(max-width: 1050px) and (orientation: portrait)");
  const [unlock, setUnlock] = useState(false);
  const [theme, setTheme] = useState(storedTheme);
  const [backupDue, setBackupDue] = useState(false);
  const [scanDraft, setScanDraft] = useState<ScanDraft>();
  const [scanMiss, setScanMiss] = useState<ScanResult | null>(null);
  /** Shelf session mode lives in App so navigating away from Scan does not destroy it. */
  const [shelfSessionMode, setShelfSessionMode] = useState<ShelfSessionMode>("idle");
  const [shelfSessionSummary, setShelfSessionSummary] = useState<ScanSessionSummaryState | null>(null);
  /** Explicit "View bottle" from an active shelf session — survives Inventory remounts. */
  const [shelfViewItem, setShelfViewItem] = useState<{ moduleId: ScanModuleId; item: Item } | null>(null);
  const [tapSeed, setTapSeed] = useState<Item>();
  const [sharedRecipeUrl, setSharedRecipeUrl] = useState("");
  const [house, setHouse] = useState<HouseInfo>(EMPTY_HOUSE);
  const [unread, setUnread] = useState(0);
  const [contactOpen, setContactOpen] = useState(false);
  const scanReviewResolver = useRef<((outcome: ScanReviewOutcome) => void) | undefined>(undefined);
  const previousPageRef = useRef(page);
  const moreButtonRef = useRef<HTMLButtonElement>(null);
  const moreCloseRef = useRef<HTMLButtonElement>(null);
  const enabledTabs = house.enabledTabs;
  const tabOrder = parseTabOrder(house.settings.tab_order);
  /** Guest landing page, respecting the keeper's tab order and visibility switches. */
  const guestLanding = firstEnabledPage(enabledTabs, tabOrder, GUEST_LANDING_CANDIDATES);
  const guestLandingRef = useRef(guestLanding);
  guestLandingRef.current = guestLanding;

  /** Hands the iPad back to a guest: drops the token and returns to the guest landing page. */
  const handToGuest = useCallback(() => {
    clearToken();
    setAdmin(false);
    setScanDraft(undefined);
    setScanMiss(null);
    setShelfSessionMode("idle");
    setShelfSessionSummary(null);
    setShelfViewItem(null);
    setUnlock(false);
    setUnread(0);
    setMoreSheet(false);
    setPage(guestLandingRef.current);
  }, []);

  // Register before request-capable mount effects. api.ts also keeps a durable
  // pending rejection if a 401 still races ahead of this subscription.
  useEffect(() => onKeeperAuthRejected(handToGuest), [handToGuest]);

  useEffect(() => { applyTheme(theme); localStorage.setItem("smokey-theme", theme); }, [theme]);
  useEffect(() => {
    document.body.classList.toggle("nav-open", moreSheet);
    return () => document.body.classList.remove("nav-open");
  }, [moreSheet]);
  // Phone portrait → bottom nav + More sheet. Landscape tablet/desktop → persistent rail.
  const phoneShell = compactNav && portraitNav;
  useEffect(() => {
    if (!phoneShell) setMoreSheet(false);
  }, [phoneShell]);
  useEffect(() => {
    if (!moreSheet) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") closeMoreSheet();
    };
    window.addEventListener("keydown", onKey);
    // Move focus into the sheet so Escape/keyboard users are not stranded outside.
    window.requestAnimationFrame(() => moreCloseRef.current?.focus());
    return () => window.removeEventListener("keydown", onKey);
  }, [moreSheet]);
  useEffect(() => {
    api<Record<string, unknown>>("/house").then((values) => {
      setHouse({
        keeperName: String(values.keeperName ?? DEFAULT_KEEPER_NAME),
        defaultPinHint: Boolean(values.defaultPinHint),
        brewfatherConfigured: Boolean(values.brewfatherConfigured),
        taplistIoConfigured: Boolean(values.taplistIoConfigured),
        colaConfigured: Boolean(values.colaConfigured),
        aiConfigured: Boolean(values.aiConfigured),
        enabledTabs: parseEnabledTabs(values.enabled_tabs),
        settings: Object.fromEntries(Object.entries(values)
          .filter(([, value]) => typeof value === "string")
          .map(([key, value]) => [key, String(value)]))
      });
    }).catch(() => {});
  }, [admin]);
  useEffect(() => {
    if (!admin && GUEST_HIDDEN_PAGES.has(page)) setPage(guestLanding);
  }, [admin, page, guestLanding]);
  useEffect(() => {
    if (pageEnabled(page, enabledTabs, admin)) return;
    setPage(guestLanding);
  }, [page, enabledTabs, guestLanding, admin]);
  useEffect(() => {
    if (!admin) return;
    const poll = () => api<{ unread: number }>("/messages/unread").then((data) => setUnread(data.unread)).catch(() => {});
    poll();
    const timer = window.setInterval(poll, 60_000);
    return () => clearInterval(timer);
  }, [admin, page]);
  useEffect(() => {
    // Stable event deep link (?event=123) opens Events without requiring Keeper unlock.
    if (parseEventIdFromSearch(window.location.search) != null) {
      setPage("events");
      return;
    }
    // Stable merch deep link (?merch=123) opens Merch without requiring Keeper unlock.
    if (parseMerchIdFromSearch(window.location.search) != null) {
      setPage("merch");
      return;
    }
    const params = new URLSearchParams(window.location.search);
    const found = extractSharedRecipeUrl({
      url: params.get("url"),
      text: params.get("text"),
      title: params.get("title")
    });
    if (!found) return;
    setSharedRecipeUrl(found);
    setPage("cocktails");
    window.history.replaceState({}, "", window.location.pathname || "/");
  }, []);
  useEffect(() => {
    if (!admin) return;
    api<Record<string,string>>("/settings").then((values) => {
      const last = Date.parse(values.lastBackupDownload ?? "");
      setBackupDue(!last || Date.now() - last > 30 * 86400000);
    }).catch(() => {});
    // Shared-iPad kiosk rule: three idle minutes hands the tablet back to guests.
    const events = ["touchstart", "mousemove", "keydown", "pointerdown", "scroll"];
    let timer = window.setTimeout(handToGuest, KIOSK_IDLE_MS);
    const touch = () => { clearTimeout(timer); timer = window.setTimeout(handToGuest, KIOSK_IDLE_MS); };
    events.forEach((event) => window.addEventListener(event, touch, { passive: true }));
    return () => { clearTimeout(timer); events.forEach((event) => window.removeEventListener(event, touch)); };
  }, [admin, handToGuest]);

  const navigate = (next: string) => {
    if (next === "mixologist") {
      setCocktailFocus("mixologist");
      setPage("cocktails");
    } else {
      if (next !== "cocktails") setCocktailFocus(null);
      setPage(next);
    }
    const leavingMore = moreSheet;
    setMoreSheet(false);
    if (navHint) dismissNavHint();
    // Destination selection dismisses More — park focus in main so it is not left on an inert sheet control.
    if (leavingMore) {
      window.requestAnimationFrame(() => {
        const main = document.querySelector("main");
        if (main instanceof HTMLElement) {
          if (!main.hasAttribute("tabindex")) main.tabIndex = -1;
          main.focus({ preventScroll: true });
        }
      });
    }
  };

  // Leaving Events or Merch must drop ?event= / ?merch= so a later refresh does not reopen the old deep link.
  // Only clear on an Events/Merch → elsewhere transition (not the initial dashboard paint before deep-link boot).
  // replaceState only — preserves unrelated query keys and does not add a history entry.
  useEffect(() => {
    const previous = previousPageRef.current;
    previousPageRef.current = page;
    if (previous === "merch" && page !== "merch" && parseMerchIdFromSearch(window.location.search) != null) {
      syncMerchDeepLinkUrl(window.location, window.history, null, "replace");
    }
    if (previous !== "events" || page === "events") return;
    if (parseEventIdFromSearch(window.location.search) == null) return;
    syncEventDeepLinkUrl(window.location, window.history, null, "replace");
  }, [page]);

  // Legacy page id: never leave a blank Mixologist page behind.
  useEffect(() => {
    if (page !== "mixologist") return;
    setCocktailFocus("mixologist");
    setPage("cocktails");
  }, [page]);
  /** Legacy single-scan only — never used by an active shelf ScanSession. */
  function handleScan(result: ScanResult) {
    if (!admin) return Promise.resolve("cancelled" as ScanReviewOutcome);
    if (shelfSessionMode === "active") {
      // Belt-and-suspenders: shelf session owns navigation; never open BottleDetail from legacy callbacks.
      return Promise.resolve("cancelled" as ScanReviewOutcome);
    }
    const table = result.table;
    const vaultId = result.source === "vault" && table ? itemId(result.product) : 0;
    if (!vaultId && (result.source === "not_found" || result.reason || !scanProductName(result))) {
      setScanMiss(result);
      return Promise.resolve("cancelled" as ScanReviewOutcome);
    }
    const draft: ScanDraft = vaultId && table
      ? { moduleId: table, key: Date.now(), values: result.product, mode: "view", source: result.source }
      : scannedInventoryDraft(result);
    setScanMiss(null);
    setScanDraft(draft);
    navigate(draft.moduleId);
    return new Promise<ScanReviewOutcome>((resolve) => {
      scanReviewResolver.current = resolve;
    });
  }
  function finishScanReview(outcome: ScanReviewOutcome) {
    setScanDraft(undefined);
    scanReviewResolver.current?.(outcome);
    scanReviewResolver.current = undefined;
  }
  async function handleScanMissPick(hit: BottleSearchHit, upc: string) {
    const table = (hit.table === "brews" ? "packaged_beer" : hit.table) as ScanModuleId;
    if (table !== "spirits" && table !== "packaged_beer" && table !== "wines") return;
    const module = modules.find((row) => row.id === table);
    if (!module) return;
    if (hit.source === "vault") {
      const id = itemId(hit.product);
      const zeroStock = isZeroStockShelfItem(table, hit.product);
      const restockPatch: Record<string, unknown> = zeroStock
        ? (table === "spirits"
          ? { stock_count: 1, fill_level: 100 }
          : table === "wines"
            ? { bottle_count: 1 }
            : { count: 1 })
        : {};
      const hadBlankUpc = Boolean(upc && !String(hit.product.upc ?? "").trim());
      let nextValues: Record<string, unknown> = {
        ...hit.product,
        ...restockPatch,
        upc: String(hit.product.upc ?? "").trim() || upc
      };
      if (id && (hadBlankUpc || zeroStock)) {
        try {
          nextValues = await api<Item>(`/inventory/${table}/${id}`, { method: "PUT", body: JSON.stringify(nextValues) });
        } catch {
          // Still open the bottle; the UPC/count can be saved from the form later.
        }
      }
      setScanMiss(null);
      setScanDraft({ moduleId: table, key: Date.now(), values: nextValues, mode: "view" });
      navigate(table);
      return;
    }
    const values = await resolveSuggestion(module, hit, upc);
    setScanMiss(null);
    setScanDraft({ moduleId: table, key: Date.now(), values, mode: "create" });
    navigate(table);
  }
  function handleScanManual(table: ScanModuleId, upc: string) {
    const draft = scannedInventoryDraft({ source: "not_found", upc, table, product: { upc, name: "", brand: "" } });
    setScanMiss(null);
    setScanDraft(draft);
    navigate(draft.moduleId);
  }
  const collectionNav = [
    { id:"dashboard",label:"Overview",icon:LayoutDashboard },
    ...modules.filter((m) => includeModuleInCollectionNav(m.id, admin)).map((m) => ({ id:m.id,label:m.label,icon:m.icon })),
    { id:"brewery",label:"Brewery Lab",icon:FlaskConical },
    { id:"cocktails",label:"What Can I Make?",icon:Wine },
    { id:"patrons",label:"Regulars",icon:Users },
    { id:"staff",label:"Meet the Crew",icon:Users },
    { id:"gallery",label:"Bar Gallery",icon:Camera },
    { id:"events",label:"Events & Parties",icon:CalendarDays },
    { id:"tipjar",label:"Tip Jar",icon:HandCoins },
    { id:"merch",label:"Merch",icon:Shirt },
    { id:"next",label:"Give us your 2 cents",icon:ThumbsUp }
  ]
    .filter((item) => pageEnabled(item.id, enabledTabs, admin))
    .sort((a, b) => tabRank(a.id, tabOrder) - tabRank(b.id, tabOrder));
  const keeperNav = sortKeeperOperations([
    { id:"brews",label:"Homebrew Log",icon:FlaskConical },
    { id:BREW_SHEET_PAGE_ID,label:BREW_SHEET_NAV_LABEL,icon:ClipboardPaste },
    { id:"messages",label:"Inbox",icon:Mail,badge:unread },
    { id:"scan",label:"Scan bottles",icon:ScanBarcode },
    { id:"import",label:"Import Review",icon:Upload },
    { id:"restock",label:"Restock",icon:ShoppingBag },
    { id:"settings",label:"Settings",icon:Settings }
  ]);
  const facebookGroupUrl = house.settings.facebook_group_url?.trim() ?? "";
  const primaryNav = selectPrimaryNav(collectionNav, admin, keeperNav);
  const moreCollection = notInPrimaryNav(collectionNav, primaryNav);
  const moreKeeper = admin ? notInPrimaryNav(keeperNav, primaryNav) : [];
  const showMoreNav = shouldShowMoreNav(moreCollection, moreKeeper);
  const moreTabActive = moreSheet || moreCollection.some((item) => item.id === page) || moreKeeper.some((item) => item.id === page);
  const allNav = [...collectionNav, ...(admin ? keeperNav : [])];
  const pageTitle = navLabel(page, allNav.find((item) => item.id === page)?.label ?? "The Smokey Barrel");
  function dismissNavHint() {
    localStorage.setItem("smokey-nav-hint-dismissed", "1");
    setNavHint(false);
  }
  function closeMoreSheet() {
    setMoreSheet(false);
    window.requestAnimationFrame(() => moreButtonRef.current?.focus());
  }
  function closeOverlays() {
    closeMoreSheet();
  }
  function toggleMore() {
    if (navHint) dismissNavHint();
    if (!phoneShell) return;
    setMoreSheet((open) => {
      if (open) {
        window.requestAnimationFrame(() => moreButtonRef.current?.focus());
        return false;
      }
      return true;
    });
  }
  function navButton(item: { id: string; label: string; icon: typeof Bottle; badge?: number }) {
    return <button key={item.id} type="button" className={page === item.id ? "active" : ""} onClick={() => navigate(item.id)} aria-current={page === item.id ? "page" : undefined}>
      <item.icon size={19}/>{navLabel(item.id, item.label)}
      {item.badge ? <span className="nav-badge">{item.badge > 99 ? "99+" : item.badge}</span> : null}
      <ChevronRight size={15}/>
    </button>;
  }

  return (
    <HouseContext.Provider value={house}>
    <div className="app-shell" data-page={page} data-mode={admin ? "keeper" : "guest"} data-shell={phoneShell ? "phone" : "rail"}>
      <aside id="nav-drawer" className="sidebar" aria-label={admin ? "House and Keeper navigation" : "Guest navigation"}>
        <div className="brand"><SbMark className="brand-mark"/><div><strong>The Smokey Barrel Bar &amp; Brewing</strong><span>PRIVATE CELLAR</span></div></div>
        <nav>
          <span className="nav-label">{admin ? "Guest destinations" : "Collection"}</span>
          {collectionNav.map(navButton)}
          {admin && <>
            <span className="nav-label">Keeper Operations</span>
            {keeperNav.map(navButton)}
          </>}
          {facebookGroupUrl && <a className="nav-external" href={facebookGroupUrl} target="_blank" rel="noreferrer">
            <ExternalLink size={19}/>Private Facebook Group<ChevronRight size={15}/>
          </a>}
        </nav>
        <div className="sidebar-footer">
          <button type="button" onClick={() => admin ? handToGuest() : setUnlock(true)}>
            {admin ? <LockOpen/> : <Lock/>}
            <span>
              <strong>Keeper Mode</strong>
              <small>{admin ? "Lock / Hand to Guest" : "Tap to unlock"}</small>
            </span>
          </button>
        </div>
      </aside>
      <main className={phoneShell ? "has-mobile-nav" : undefined}>
        <header className="topbar">
          <div className="topbar-start">
            {phoneShell && <SbMark className="topbar-brand"/>}
            <span className="topbar-title">{pageTitle}</span>
          </div>
          <div className="top-actions">
            {admin && <button className="kiosk-lock" onClick={handToGuest}>
              <Lock size={18}/> Lock / Hand to Guest
            </button>}
            {admin && <button className="icon-button topbar-inbox" onClick={() => navigate("messages")} aria-label={unread ? `${unread} unread messages` : "Inbox"}>
              <Mail/>
              {unread > 0 && <span className="topbar-badge">{unread > 99 ? "99+" : unread}</span>}
            </button>}
            <button
              type="button"
              className="icon-button"
              onClick={() => setTheme(cycleTheme(theme))}
              aria-label={themeToggleLabel(theme)}
              title={themeToggleLabel(theme)}
            >{theme === "light" ? <Sun aria-hidden="true"/> : <Moon aria-hidden="true"/>}</button>
          </div>
        </header>
        {admin && backupDue && <button className="backup-banner" onClick={() => navigate("settings")}><Database size={17}/><span>Your last portable backup is over 30 days old.</span><strong>Back up now</strong></button>}
        {navHint && phoneShell && showMoreNav && <div className="nav-hint-banner" role="status">
          <Menu size={16}/>
          <span>The rest of the house lives in <strong>More</strong> — tap the tab below.</span>
          <button type="button" className="nav-hint-dismiss" onClick={dismissNavHint} aria-label="Dismiss navigation hint"><X size={16}/></button>
        </div>}
        <div className="page">
          {page === "dashboard" && <Dashboard admin={admin} go={navigate}/>}
          {modules.map((module) => page === module.id && <Inventory
            key={module.id}
            module={module}
            admin={admin}
            scanDraft={scanDraft?.moduleId===module.id?scanDraft:undefined}
            finishScanReview={finishScanReview}
            openScanner={() => navigate("scan")}
            openItem={shelfViewItem?.moduleId === module.id ? shelfViewItem.item : undefined}
            onOpenItemConsumed={() => setShelfViewItem(null)}
            ensureCollection={() => navigate(module.id)}
            openBreweryLab={() => navigate("brewery")}
            seedCreate={module.id === "taps" ? tapSeed : undefined}
            onSeedConsumed={() => setTapSeed(undefined)}
            onPutOnTap={admin && module.id === "brews" ? async (brew) => {
              const taps = await api<Item[]>("/inventory/taps");
              const slot = [...taps].sort((a, b) => Number(a.tap_number) - Number(b.tap_number)).find(isTapEmpty) ?? taps[0];
              setTapSeed({
                ...(slot ?? { tap_number: firstEmptyTapNumber(taps) }),
                ...brewToTap(brew),
                id: slot?.id ?? 0,
                tap_number: slot?.tap_number ?? firstEmptyTapNumber(taps),
                keg_size_l: slot?.keg_size_l ?? DEFAULT_KEG_L
              } as Item);
              navigate("taps");
            } : undefined}
          />)}
          {page === "cocktails" && <Cocktails admin={admin} sharedUrl={admin ? sharedRecipeUrl : ""} onSharedConsumed={() => setSharedRecipeUrl("")} focusMixologist={cocktailFocus === "mixologist"} onMixologistFocused={() => setCocktailFocus(null)}/>}
          {page === "next" && <WhatsNextPage admin={admin}/>}
          {admin && (page === "scan" || shelfSessionMode !== "idle") && (
            <div className={page === "scan" ? undefined : "scan-session-parked"} hidden={page !== "scan"} aria-hidden={page !== "scan"}>
              <ScanPage
                visible={page === "scan"}
                sessionMode={shelfSessionMode}
                sessionSummary={shelfSessionSummary}
                onSessionModeChange={setShelfSessionMode}
                onSessionSummaryChange={setShelfSessionSummary}
                onProduct={handleScan}
                miss={scanMiss}
                onMiss={(result) => setScanMiss(result)}
                onRescan={() => setScanMiss(null)}
                onPickMiss={handleScanMissPick}
                onManual={handleScanManual}
                onOpenImport={() => navigate("import")}
                onViewBottle={(table, id) => {
                  void (async () => {
                    try {
                      const rows = await api<Item[]>(`/inventory/${table}`);
                      const found = rows.find((row) => Number(row.id) === Number(id));
                      if (!found) return;
                      setShelfViewItem({ moduleId: table, item: found });
                      navigate(table);
                    } catch {
                      // Keep the shelf session; detail open is optional.
                    }
                  })();
                }}
                onFinishNavigate={(target) => navigate(target)}
              />
            </div>
          )}
          {page === "import" && admin && <>
            <PageTitle eyebrow="VAULT TOOLS" title="Import Review." subtitle="Overnight CSV hits wait here as Ready. Misses stay until you search, scan a label, add by hand, or skip. Commit writes Ready rows only."/>
            <ImportReview
              onConfirmHit={handleScan}
              onManual={handleScanManual}
              onSearchPick={handleScanMissPick}
            />
          </>}
          {page === "restock" && admin && <RestockPage go={navigate}/>}
          {page === "messages" && admin && <MessagesInbox onUnreadChange={setUnread}/>}
          {page === "brewery" && <BreweryLab admin={admin} keeperName={house.keeperName} go={navigate}/>}
          {page === BREW_SHEET_PAGE_ID && admin && <BrewRecipeBuilder/>}
          {page === "patrons" && <PatronsPage admin={admin} keeperName={house.keeperName}/>}
          {page === "staff" && <StaffPage admin={admin} keeperName={house.keeperName}/>}
          {page === "gallery" && <GalleryPage admin={admin} keeperName={house.keeperName}/>}
          {page === "events" && <EventsPage admin={admin} keeperName={house.keeperName}/>}
          {page === "tipjar" && <TipJarPage settings={house.settings} keeperName={house.keeperName}/>}
          {page === "merch" && <MerchPage admin={admin} keeperName={house.keeperName}/>}
          {page === "settings" && admin && <SettingsPage theme={theme} setTheme={setTheme} go={navigate} onHouseChange={(next) => setHouse((current) => ({
            ...current,
            ...next,
            settings: { ...current.settings, ...(next.settings ?? {}) }
          }))}/>}
        </div>
        {!admin && <GuestFooter locationText={house.settings.bar_location_text ?? ""} onContact={() => setContactOpen(true)}/>}
        {phoneShell && <nav className="mobile-bottom-nav" aria-label="Primary navigation">
          {primaryNav.map((item) => (
            <button key={item.id} type="button" className={page === item.id ? "active" : ""} onClick={() => navigate(item.id)} aria-current={page === item.id ? "page" : undefined}>
              <item.icon size={20}/>
              <span>{navLabel(item.id, item.label)}</span>
              {item.badge ? <span className="mobile-nav-badge">{item.badge > 99 ? "99+" : item.badge}</span> : null}
            </button>
          ))}
          {showMoreNav && <button
            ref={moreButtonRef}
            type="button"
            className={moreTabActive ? "active" : ""}
            onClick={toggleMore}
            aria-label={moreSheet ? "Close more menu" : "Open more menu"}
            aria-expanded={moreSheet}
            aria-controls="more-sheet"
          >
            {moreSheet ? <ChevronUp size={20} aria-hidden="true"/> : <Menu size={20} aria-hidden="true"/>}
            <span>More</span>
          </button>}
        </nav>}
      </main>
      {phoneShell && <>
      <button
        type="button"
        className={moreSheet ? "more-sheet-overlay open" : "more-sheet-overlay"}
        onClick={closeOverlays}
        aria-label="Close more menu"
        tabIndex={-1}
        {...(moreSheet ? {} : { inert: true })}
      />
      <div
        id="more-sheet"
        className={moreSheet ? "more-sheet open" : "more-sheet"}
        role="dialog"
        aria-modal="true"
        aria-label="More sections"
        {...(moreSheet ? {} : { inert: true })}
      >
        <div className="more-sheet-chrome">
          <div className="more-sheet-handle" aria-hidden="true"/>
          <div className="more-sheet-heading">
            <p className="more-sheet-kicker">More from the house</p>
            <button
              ref={moreCloseRef}
              type="button"
              className="icon-button more-sheet-close"
              onClick={closeOverlays}
              aria-label="Close more menu"
            >
              <X size={18} aria-hidden="true"/>
            </button>
          </div>
        </div>
        <div className="more-sheet-body">
          {moreCollection.length > 0 && <>
            <span className="nav-label">Collection</span>
            {moreCollection.map((item) => (
              <button key={item.id} type="button" className={page === item.id ? "more-sheet-item active" : "more-sheet-item"} onClick={() => navigate(item.id)} aria-current={page === item.id ? "page" : undefined}>
                <item.icon size={19}/>{navLabel(item.id, item.label)}
                <ChevronRight size={15}/>
              </button>
            ))}
          </>}
          {moreKeeper.length > 0 && <>
            <span className="nav-label">Keeper Operations</span>
            {moreKeeper.map((item) => (
              <button key={item.id} type="button" className={page === item.id ? "more-sheet-item active" : "more-sheet-item"} onClick={() => navigate(item.id)} aria-current={page === item.id ? "page" : undefined}>
                <item.icon size={19}/>{navLabel(item.id, item.label)}
                {item.badge ? <span className="nav-badge">{item.badge > 99 ? "99+" : item.badge}</span> : null}
                <ChevronRight size={15}/>
              </button>
            ))}
          </>}
          {facebookGroupUrl && <a className="more-sheet-item more-sheet-social" href={facebookGroupUrl} target="_blank" rel="noreferrer">
            <ExternalLink size={19}/>Private Facebook Group<ChevronRight size={15}/>
          </a>}
        </div>
        <button
          type="button"
          className="more-sheet-lock"
          onClick={() => { closeOverlays(); admin ? handToGuest() : setUnlock(true); }}
        >
          {admin ? <LockOpen size={19}/> : <Lock size={19}/>}
          <span>
            <strong>Keeper Mode</strong>
            <small>{admin ? "Lock / Hand to Guest" : "Tap to unlock"}</small>
          </span>
        </button>
      </div>
      </>}
      {unlock && <Unlock onClose={() => { setUnlock(false); if (scanDraft) finishScanReview("cancelled"); }} onSuccess={() => { setAdmin(true); setUnlock(false); }}/>}
      {contactOpen && <ContactModal keeperName={house.keeperName} close={() => setContactOpen(false)}/>}
    </div>
    </HouseContext.Provider>
  );
}

function Dashboard({ admin, go }: { admin: boolean; go: (page: string) => void }) {
  const { keeperName, enabledTabs, aiConfigured, settings } = useHouse();
  const [snap, setSnap] = useState<OverviewSnapshot>();
  const [restock, setRestock] = useState<{ items: RestockItem[]; open: number; total: number }>();
  const [error, setError] = useState("");
  // Eyebrow = time-of-day only. Configurable homepage message is the sole hero statement;
  // when disabled it is hidden for Guest and Keeper alike (no alternate greeting fallback).
  // Empty-house fallback copy stays in overview helpers — not rendered in this hero.
  const greeting = overviewGreeting(new Date(), !admin);
  const homepageMessage = publishedHomepageMessage(settings);
  function load() {
    setError("");
    api<OverviewSnapshot>("/overview")
      .then(setSnap)
      .catch((err) => setError(err instanceof Error ? err.message : "Could not load the house snapshot."));
    if (!admin) {
      setRestock(undefined);
      return;
    }
    api<{ items: RestockItem[]; open: number; total: number }>("/restock")
      .then(setRestock)
      .catch(() => setRestock(undefined));
  }
  useEffect(() => { load(); }, [admin]);
  return <>
    {error && <div className="ai-error load-error"><CircleAlert/><div><strong>Could not load Overview</strong><span>{error}</span></div></div>}
    <div className="home-stack">
    <div className="home-opening">
    <div className="home-hero-pin">
    <div className="hero">
      <div className="hero-copy">
        <span className="eyebrow">{greeting.eyebrow}</span>
        <span className="hero-wordmark" role="heading" aria-level={1}>
          <SmokeyBarrelWordmark/>
        </span>
        {homepageMessage ? <p className="hero-message">{homepageMessage}</p> : null}
      </div>
      {/* Decorative hop-vine filigree only — non-interactive, aria-hidden, and it
          fades out before the CTAs (PR159). */}
      <HopFiligree className="hero-filigree"/>
    </div>
    </div>
    {/* In-flow spacer: padding alone is not a reliable sticky runway in all engines. */}
    <div className="home-hero-runway" aria-hidden="true"/>
    </div>
    <div className="home-content">
    {!admin && pageEnabled("cocktails", enabledTabs) && <div className="tonight-cta">
      <button type="button" className="primary" onClick={() => go("cocktails")}><Search size={18}/> Find a drink</button>
      {aiConfigured && <button type="button" className="secondary" onClick={() => go("mixologist")}><Sparkles size={18}/> Ask the mixologist</button>}
      {pageEnabled("spirits", enabledTabs) && <button type="button" className="secondary" onClick={() => go("spirits")}><Bottle size={18}/> Browse the shelf</button>}
    </div>}
    <section>
      <div className="section-heading">
        <div><span className="eyebrow">AT A GLANCE</span><h2>Inside The Smokey Barrel</h2></div>
      </div>
      <OverviewStats snapshot={snap} admin={admin} loading={!snap && !error} onNavigate={go}/>
    </section>
    {snap && <section className="overview-board">
      <div className="section-heading"><div><span className="eyebrow">ON TAP</span><h2>What's pouring</h2></div><button type="button" className="secondary" onClick={() => go("taps")}>All handles</button></div>
      <div className="overview-taps">
        {(snap.taps.list.length ? snap.taps.list : Array.from({ length: 7 }, (_, i) => ({
          tap_number: i + 1, title: "None", maker: "", style: "", abv: "", remaining_pct: 0, pints: 0, image_url: "", source_type: "", empty: true
        }))).map((tap) => (
          <button type="button" className={`overview-tap${tap.empty ? " empty" : ""}`} key={tap.tap_number} onClick={() => go("taps")}>
            <span className="eyebrow">TAP {tap.tap_number}</span>
            <strong>{tap.title}</strong>
            <small>{tap.empty ? "Nothing pouring" : [tap.style, tap.abv ? `${tap.abv}%` : "", admin && tap.pints ? `${tap.pints} pints` : ""].filter(Boolean).join(" · ")}</small>
            {!tap.empty && <span className="overview-tap-fill"><span style={{ width: `${tap.remaining_pct}%` }}/></span>}
          </button>
        ))}
      </div>
    </section>}
    {admin && snap && snap.cocktails.favorites.length > 0 && <section className="favorite-board">
      <div className="section-heading"><div><span className="eyebrow">BEHIND THE STICK</span><h2>Bartender favorites</h2></div><button type="button" className="secondary" onClick={() => go("cocktails")}>Recipe book</button></div>
      <div className="favorite-row">
        {snap.cocktails.favorites.map((drink) => (
          <button type="button" className="favorite-card" key={drink.id} onClick={() => go("cocktails")}>
            <div className="card-icon">{drink.image_url ? <img src={drink.image_url} alt={drink.name}/> : <Star/>}</div>
            <div>
              <span className="eyebrow">{drink.readiness === "ready" ? "READY TO POUR" : drink.readiness === "almost" ? "ONE ITEM AWAY" : "BUILD THE SHELF"}</span>
              <strong>{drink.name}</strong>
              <small>{[drink.method, drink.glassware].filter(Boolean).join(" · ")}</small>
            </div>
          </button>
        ))}
      </div>
    </section>}
    {!admin && snap && snap.cocktails.offMenu.length > 0 && <section className="favorite-board">
      <div className="section-heading"><div><span className="eyebrow">WE’VE NEVER TRIED THIS BEFORE</span><h2>Off the menu</h2></div><button type="button" className="secondary" onClick={() => go("cocktails")}>Recipe book</button></div>
      <div className="favorite-row">
        {snap.cocktails.offMenu.map((drink) => (
          <button type="button" className="favorite-card" key={drink.id} onClick={() => go("cocktails")}>
            <div className="card-icon">{drink.image_url ? <img src={drink.image_url} alt={drink.name}/> : <Wine/>}</div>
            <div>
              <span className="eyebrow">OFF THE MENU</span>
              <strong>{drink.name}</strong>
              <small>{[drink.method, drink.glassware].filter(Boolean).join(" · ")}</small>
            </div>
          </button>
        ))}
      </div>
    </section>}
    {snap && snap.pours.length > 0 && <section className="ticket-board">
      <div className="section-heading"><div><span className="eyebrow">TONIGHT</span><h2>{admin ? "Poured since 4am" : "What’s gone out"}</h2></div><span className="guest-badge">{snap.pours.length}</span></div>
      <div className="ticket-row">
        {snap.pours.map((pour: OverviewPour) => (
          <article className="ticket-card" key={pour.id}>
            <div>
              <span className="eyebrow">{pour.amount ? pour.amount.toUpperCase() : "POUR"}{pour.guest_name ? ` · FOR ${pour.guest_name.toUpperCase()}` : ""}</span>
              <h3>{pour.name}</h3>
            </div>
          </article>
        ))}
      </div>
    </section>}
    {snap && snap.brews.list.length > 0 && <section className="overview-board">
      <div className="section-heading"><div><span className="eyebrow">BREWERY LAB</span><h2>In the pipeline</h2></div><button type="button" className="secondary" onClick={() => go(admin ? "brews" : "brewery")}>{admin ? "Open log" : "What’s brewing"}</button></div>
      <div className="overview-brew-row">
        {snap.brews.list.map((brew) => (
          <button type="button" className="overview-brew" key={brew.id || brew.batch_name} onClick={() => go(admin ? "brews" : "brewery")}>
            <span className="eyebrow">{brew.status.toUpperCase()}</span>
            <strong>{brew.batch_name}</strong>
            <small>{[brew.style, brew.abv ? `${brew.abv}% ABV` : "", brew.on_tap].filter(Boolean).join(" · ")}</small>
          </button>
        ))}
      </div>
    </section>}
    {admin && restock && restock.open > 0 && <section className="overview-board">
      <div className="section-heading">
        <div><span className="eyebrow">NEED TO RESTOCK</span><h2>{restock.open} to pick up</h2></div>
        <button type="button" className="secondary" onClick={() => go("restock")}>Open list</button>
      </div>
      <div className="overview-low-row">
        {restock.items.filter((item) => !item.got).slice(0, 8).map((item) => (
          <button type="button" className="overview-low" key={item.key} onClick={() => go("restock")}>
            <div className="card-icon">{item.image_url ? <img src={item.image_url} alt=""/> : <ShoppingBag/>}</div>
            <div>
              <span className="eyebrow">{item.kind === "wanted" ? "WANTED" : item.kind === "ingredient" ? "MIXER" : item.kind === "wines" ? "WINE" : item.kind === "packaged_beer" ? "COLD ROOM" : "SPIRITS"}</span>
              <strong>{item.name}</strong>
              <small>{item.reason}</small>
            </div>
          </button>
        ))}
      </div>
    </section>}
    {admin && snap && snap.low.length > 0 && !(restock && restock.open > 0) && <section className="overview-board">
      <div className="section-heading"><div><span className="eyebrow">CELLAR WATCH</span><h2>Running low</h2></div></div>
      <div className="overview-low-row">
        {snap.low.map((item) => (
          <button type="button" className="overview-low" key={`${item.module}-${item.id}`} onClick={() => go(item.module)}>
            <div className="card-icon">{item.image_url ? <img src={item.image_url} alt=""/> : <Bottle/>}</div>
            <div>
              <span className="eyebrow">{item.module === "wines" ? "WINE" : item.module === "packaged_beer" ? "COLD ROOM" : "SPIRITS"}</span>
              <strong>{item.name}</strong>
              <small>{item.detail}</small>
            </div>
          </button>
        ))}
      </div>
    </section>}
    <section className="feature-grid">
      <button className="feature-card warm feature-card-lead" onClick={() => go("cocktails")}><div><span className="eyebrow">SURPRISE ME · SEASONAL</span><h2>What can I make?</h2><p>Shelf-matched recipes first — then ask the Mixologist when you want something custom.</p></div><Shuffle size={56}/></button>
      {landingFeedbackCtaEnabled(enabledTabs, admin) && (
        <button className="feature-card" onClick={() => go("next")}><div><span className="eyebrow">GUEST PICKS</span><h2>Give us your 2 cents</h2><p>Request liquor and wine, then vote the next keg and brew {keeperName} puts up.</p></div><ThumbsUp size={56}/></button>
      )}
    </section>
    </div>
    </div>
  </>;
}

type RestockList = { items: RestockItem[]; open: number; total: number; thresholds?: RestockThresholds };

function restockRuleHint(thresholds?: RestockThresholds): string {
  const rules = parseRestockThresholds({
    restockPackagedBelow: thresholds ? String(thresholds.packagedBelow) : undefined,
    restockSpiritFill: thresholds ? String(thresholds.spiritFill) : undefined,
    restockWineBelow: thresholds ? String(thresholds.wineBelow) : undefined
  });
  const fill = FILL_STOPS.find((stop) => stop.percent === rules.spiritFill)?.label ?? "¼";
  return `Cans below ${rules.packagedBelow} · spirits at or below ${fill} · wine below ${rules.wineBelow}`;
}

function restockKindLabel(kind: RestockItem["kind"]): string {
  if (kind === "wanted") return "WANTED";
  if (kind === "ingredient") return "MIXER / BOTTLE";
  if (kind === "wines") return "WINE";
  if (kind === "packaged_beer") return "COLD ROOM";
  return "SPIRITS";
}

function RestockPage({ go }:{ go: (page: string) => void }) {
  const [data, setData] = useState<RestockList>();
  const [filter, setFilter] = useState<"open" | "got" | "all">("open");
  const [error, setError] = useState("");
  const [wantName, setWantName] = useState("");
  const [wantNote, setWantNote] = useState("");
  const [wantLabel, setWantLabel] = useState<WantedLabel>("bottle");
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState("");
  const canShare = typeof navigator !== "undefined" && typeof navigator.share === "function";
  function load() {
    setError("");
    api<RestockList>("/restock")
      .then(setData)
      .catch((err) => setError(err instanceof Error ? err.message : "Could not load the restock list."));
  }
  useEffect(() => { load(); }, []);
  async function toggle(item: RestockItem) {
    try {
      const next = await api<RestockList>("/restock/check", {
        method: "POST",
        body: JSON.stringify({ key: item.key, got: !item.got })
      });
      setData(next);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update that item");
    }
  }
  async function addWanted(e: React.FormEvent) {
    e.preventDefault();
    if (!wantName.trim() || saving) return;
    setSaving(true);
    setError("");
    try {
      const next = await api<RestockList>("/restock/wanted", {
        method: "POST",
        body: JSON.stringify({ name: wantName, note: wantNote, label: wantLabel })
      });
      setData(next);
      setWantName("");
      setWantNote("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not add that");
    } finally {
      setSaving(false);
    }
  }
  async function dropWanted(item: RestockItem) {
    if (!item.id) return;
    try {
      const next = await api<RestockList>(`/restock/wanted/${item.id}`, { method: "DELETE" });
      setData(next);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not drop that");
    }
  }
  async function shareList() {
    const text = formatRestockShare(data?.items ?? []);
    if (!text) {
      setNotice("Nothing left to pick up.");
      return;
    }
    try {
      if (canShare) {
        await navigator.share({ title: "Smokey Barrel restock", text });
        return;
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") return;
    }
    try {
      await navigator.clipboard.writeText(text);
      setNotice("List copied. Paste it into Keep or anywhere else.");
    } catch {
      setNotice("Could not copy the list.");
    }
  }
  const shown = (data?.items ?? []).filter((item) => filter === "all" || (filter === "got" ? item.got : !item.got));
  const wanted = shown.filter((item) => item.kind === "wanted");
  const low = shown.filter((item) => item.kind !== "wanted");
  return <>
    <PageTitle
      eyebrow="STORE RUN"
      title="What to pick up."
      subtitle={data ? `${data.open} still needed · ${data.total} on the list. ${restockRuleHint(data.thresholds)}.` : "Empty bottles, low cans, last wines, mixers that unlock a favorite, and bottles you want for The Smokey Barrel."}
    />
    {error && <div className="ai-error load-error"><CircleAlert/><div><strong>Could not load restock</strong><span>{error}</span></div></div>}
    <section className="wanted-card">
      <span className="eyebrow">WANTED FOR THE VAULT</span>
      <h2>Not on the shelf yet</h2>
      <p>Add a bottle or mixer when it crosses your mind. It stays here until you drop it — even if it is not in inventory.</p>
      <form className="wanted-form" onSubmit={(e) => void addWanted(e)}>
        <div className="chip-row restock-stops">
          {([["bottle", "Bottle"], ["mixer", "Mixer"]] as const).map(([id, label]) => (
            <button type="button" key={id} className={`chip${wantLabel === id ? " active" : ""}`} onClick={() => setWantLabel(id)}>{label}</button>
          ))}
        </div>
        <input value={wantName} onChange={(e) => setWantName(e.target.value)} maxLength={MAX_WANTED_NAME} placeholder="Green Chartreuse, orgeat, a rye you keep meaning to buy…" autoComplete="off"/>
        <input value={wantNote} onChange={(e) => setWantNote(e.target.value)} maxLength={MAX_WANTED_NOTE} placeholder="Note (optional) — store, size, why"/>
        <button className="primary" disabled={!wantName.trim() || saving}><Plus size={16}/> Add to list</button>
      </form>
    </section>
    <div className="cocktail-toolbar">
      <div className="segmented cocktail-filters">
        {([["open", "Still need"], ["got", "Grabbed"], ["all", "All"]] as const).map(([id, label]) => (
          <button key={id} className={filter === id ? "active" : ""} onClick={() => setFilter(id)}>{label}</button>
        ))}
      </div>
      <div className="toolbar-actions">
        <button type="button" className="secondary" onClick={() => void shareList()} disabled={!(data?.open)}>{canShare ? <Share2 size={16}/> : <Copy size={16}/>} {canShare ? "Share list" : "Copy list"}</button>
        <button type="button" className="secondary" onClick={() => go("settings")}>Change rules</button>
      </div>
    </div>
    {!shown.length ? <Empty icon={ShoppingBag} title={filter === "got" ? "Nothing grabbed yet" : "Shelf looks stocked"} text={filter === "got" ? "Tap a bottle when you pick it up." : "When something hits the cutoff you set, or you add a wanted bottle, it lands here."}/> :
      <div className="restock-list">
        {wanted.map((item) => (
          <div className={`restock-row${item.got ? " got" : ""}`} key={item.key}>
            <button type="button" className="restock-main" onClick={() => void toggle(item)}>
              <span className="restock-check" aria-hidden="true">{item.got ? "✓" : ""}</span>
              <div className="card-icon"><ShoppingBag/></div>
              <div>
                <span className="eyebrow">{restockKindLabel(item.kind)}</span>
                <strong>{item.name}</strong>
                <small>{item.reason}</small>
              </div>
            </button>
            <button type="button" className="icon-button danger restock-drop" aria-label="Drop from wanted list" onClick={() => void dropWanted(item)}><Trash2 size={17}/></button>
          </div>
        ))}
        {low.map((item) => (
          <button type="button" className={`restock-row${item.got ? " got" : ""}`} key={item.key} onClick={() => void toggle(item)}>
            <span className="restock-check" aria-hidden="true">{item.got ? "✓" : ""}</span>
            <div className="card-icon">{item.image_url ? <img src={item.image_url} alt=""/> : <ShoppingBag/>}</div>
            <div>
              <span className="eyebrow">{restockKindLabel(item.kind)}</span>
              <strong>{item.name}</strong>
              <small>{item.reason}</small>
            </div>
            {item.module ? <span className="restock-open" onClick={(e) => { e.stopPropagation(); go(item.module!); }}>Open</span> : null}
          </button>
        ))}
      </div>}
    {notice && <div className="toast">{notice}</div>}
  </>;
}

const SHELF_KINDS: { id: NextKind; label: string }[] = [
  { id: "spirits", label: "Liquor" },
  { id: "wines", label: "Wine" }
];

function nextKindLabel(kind: NextKind) {
  if (kind === "wines") return "WINE";
  if (kind === "keg") return "KEG";
  if (kind === "brew") return "BREW";
  return "LIQUOR";
}

function WhatsNextPage({ admin }: { admin: boolean }) {
  const { keeperName } = useHouse();
  const [boards, setBoards] = useState<NextBoards>({ shelf: [], keg: [], brew: [] });
  const [error, setError] = useState("");
  const [shelfKind, setShelfKind] = useState<NextKind>("spirits");
  const [shelfQuery, setShelfQuery] = useState("");
  const [shelfLocked, setShelfLocked] = useState("");
  const [kegQuery, setKegQuery] = useState("");
  const [kegLocked, setKegLocked] = useState("");
  const [brewName, setBrewName] = useState("");
  const voter = voterId();

  function load() {
    setError("");
    api<NextBoards>(`/next?voter=${encodeURIComponent(voter)}`)
      .then(setBoards)
      .catch((err) => setError(err instanceof Error ? err.message : "Could not load the board."));
  }
  useEffect(() => { load(); }, []);

  async function add(partial: { board: "shelf" | "keg" | "brew"; name: string; maker?: string; kind?: NextKind; image_url?: string }) {
    setError("");
    try {
      const next = await api<NextBoards>("/next", {
        method: "POST",
        body: JSON.stringify({ voter, ...partial })
      });
      setBoards(next);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not add that");
    }
  }

  async function vote(id: number, value?: 1 | -1) {
    setError("");
    try {
      setBoards(await api<NextBoards>(`/next/${id}/vote`, { method: "POST", body: JSON.stringify({ voter, value }) }));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save vote");
    }
  }

  async function drop(item: NextItem) {
    if (!confirm(`Remove ${item.name} from the board?`)) return;
    try {
      await api(`/next/${item.id}`, { method: "DELETE" });
      load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not remove that");
    }
  }

  function pickHit(board: "shelf" | "keg", hit: BottleSearchHit) {
    const name = String(hit.product.name ?? hit.product.product_name ?? hit.product.brewery_batch ?? hit.product.batch_name ?? "").trim();
    const maker = String(hit.product.brand ?? hit.product.brewery ?? hit.product.producer ?? hit.product.maker ?? "").trim();
    const kind: NextKind = board === "keg" ? "keg" : hit.table === "wines" ? "wines" : "spirits";
    void add({ board, name, maker, kind, image_url: String(hit.product.image_url ?? "") });
    if (board === "shelf") { setShelfQuery(""); setShelfLocked(name); }
    else { setKegQuery(""); setKegLocked(name); }
  }

  function submitFreeform(event: FormEvent, board: "shelf" | "keg" | "brew") {
    event.preventDefault();
    const name = board === "brew" ? brewName : board === "keg" ? kegQuery : shelfQuery;
    if (board === "shelf") void add({ board, name, kind: shelfKind });
    else if (board === "keg") void add({ board, name, kind: "keg" });
    else void add({ board, name, kind: "brew" });
    if (board === "shelf") { setShelfQuery(""); setShelfLocked(name); }
    if (board === "keg") { setKegQuery(""); setKegLocked(name); }
    if (board === "brew") setBrewName("");
  }

  function boardList(items: NextItem[], mode: "up" | "updown", empty: string) {
    if (!items.length) return <p className="next-empty">{empty}</p>;
    return <div className="next-list">
      {items.map((item) => (
        <div className="next-row" key={item.id}>
          {mode === "up" ? (
            <button type="button" className={`next-vote${item.mine === 1 ? " active" : ""}`} aria-pressed={item.mine === 1} aria-label={`Vote for ${item.name}`} onClick={() => void vote(item.id)}>
              <ThumbsUp size={18}/>
              <strong>{item.up}</strong>
            </button>
          ) : (
            <div className="next-vote-pair">
              <button type="button" className={`vote-button${item.mine === 1 ? " active" : ""}`} aria-label={`Upvote ${item.name}`} aria-pressed={item.mine === 1} onClick={() => void vote(item.id, 1)}>
                <ChevronUp size={22}/>
              </button>
              <div className="vote-score">
                <strong>{item.net}</strong>
                <small>{item.up} up · {item.down} down</small>
              </div>
              <button type="button" className={`vote-button down${item.mine === -1 ? " active" : ""}`} aria-label={`Downvote ${item.name}`} aria-pressed={item.mine === -1} onClick={() => void vote(item.id, -1)}>
                <ChevronDown size={22}/>
              </button>
            </div>
          )}
          <div className="card-icon">{item.image_url ? <img src={item.image_url} alt=""/> : <ThumbsUp size={18}/>}</div>
          <div className="next-main">
            <span className="eyebrow">{nextKindLabel(item.kind)}</span>
            <strong>{item.name}</strong>
            {item.maker ? <small>{item.maker}</small> : null}
          </div>
          {admin && <button type="button" className="icon-button danger" aria-label={`Remove ${item.name}`} onClick={() => void drop(item)}><Trash2 size={17}/></button>}
        </div>
      ))}
    </div>;
  }

  return <>
    <PageTitle
      eyebrow="GUEST PICKS"
      title="Give us your 2 cents."
      subtitle={`Ask for liquor and wine you want at The Smokey Barrel. ${keeperName} puts kegs and brew ideas on the board — tap up or down for what you’d actually drink.`}
    />
    {error && <div className="ai-error load-error"><CircleAlert/><div><strong>Could not update the board</strong><span>{error}</span></div></div>}

    <section className="next-board">
      <div className="section-heading"><div><span className="eyebrow">ON THE SHELF</span><h2>Liquor &amp; wine</h2></div></div>
      <div className="next-add">
        <div className="chip-row">
          {SHELF_KINDS.map((kind) => (
            <button type="button" key={kind.id} className={`chip${shelfKind === kind.id ? " active" : ""}`} onClick={() => setShelfKind(kind.id)}>{kind.label}</button>
          ))}
        </div>
        <form className="wanted-form" onSubmit={(event) => submitFreeform(event, "shelf")}>
          <div className="suggest-wrap">
            <input value={shelfQuery} onChange={(e) => { setShelfQuery(e.target.value); setShelfLocked(""); }} maxLength={MAX_NEXT_NAME} placeholder="Search a bottle or wine…" autoComplete="off"/>
            <BottleSuggest
              moduleId={shelfKind}
              query={shelfQuery}
              locked={shelfLocked}
              onPick={(hit) => pickHit("shelf", hit)}
              allowCustomAdd
              onCustomAdd={(name) => {
                void add({ board: "shelf", name, kind: shelfKind });
                setShelfQuery("");
                setShelfLocked(name);
              }}
            />
          </div>
          <button className="primary" type="submit" disabled={!shelfQuery.trim()}><Plus size={16}/> Add to the board</button>
        </form>
      </div>
      {boardList(boards.shelf, "up", "Add a liquor or wine you want to see next.")}
    </section>

    <section className="next-board">
      <div className="section-heading"><div><span className="eyebrow">ON TAP</span><h2>Next keg</h2></div></div>
      <p className="next-lede">What would you actually drink if {keeperName} tapped one of these?</p>
      {admin && <div className="next-add">
        <form className="wanted-form" onSubmit={(event) => submitFreeform(event, "keg")}>
          <div className="suggest-wrap">
            <input value={kegQuery} onChange={(e) => { setKegQuery(e.target.value); setKegLocked(""); }} maxLength={MAX_NEXT_NAME} placeholder="Search a beer or type a keg idea…" autoComplete="off"/>
            <BottleSuggest
              moduleId="keg"
              query={kegQuery}
              locked={kegLocked}
              onPick={(hit) => pickHit("keg", hit)}
              allowCustomAdd
              onCustomAdd={(name) => {
                void add({ board: "keg", name, kind: "keg" });
                setKegQuery("");
                setKegLocked(name);
              }}
            />
          </div>
          <button className="primary" type="submit" disabled={!kegQuery.trim()}><Plus size={16}/> Put on the board</button>
        </form>
        <div className="chip-row restock-stops">
          {BEER_STYLES.filter((style) => style !== "Other").map((style) => (
            <button type="button" key={style} className="chip" onClick={() => void add({ board: "keg", name: style, kind: "keg" })}>{style}</button>
          ))}
        </div>
      </div>}
      {boardList(boards.keg, "updown", admin ? "Add keg options guests can vote on." : `${keeperName} hasn’t put kegs up for a vote yet.`)}
    </section>

    <section className="next-board">
      <div className="section-heading"><div><span className="eyebrow">IN THE LAB</span><h2>Next brew</h2></div></div>
      <p className="next-lede">Help {keeperName} pick the next batch from the options they put up.</p>
      {admin && <div className="next-add">
        <div className="chip-row restock-stops">
          {BEER_STYLES.filter((style) => style !== "Other").map((style) => (
            <button type="button" key={style} className="chip" onClick={() => void add({ board: "brew", name: style, kind: "brew" })}>{style}</button>
          ))}
        </div>
        <form className="wanted-form" onSubmit={(event) => submitFreeform(event, "brew")}>
          <input value={brewName} onChange={(e) => setBrewName(e.target.value)} maxLength={MAX_NEXT_NAME} placeholder="Coffee stout, hoppy pils, saison with apricot…"/>
          <button className="primary" type="submit" disabled={!brewName.trim()}><Plus size={16}/> Put on the board</button>
        </form>
      </div>}
      {boardList(boards.brew, "updown", admin ? "Add brew ideas guests can vote on." : `${keeperName} hasn’t put brew ideas up for a vote yet.`)}
    </section>
  </>;
}

function emptyScanSummary() {
  return { total: 0, added: 0, updated: 0, needsReview: 0, failed: 0, startedAt: Date.now() };
}

type ScanSessionSummaryState = ReturnType<typeof emptyScanSummary>;

function ScanPage({
  visible,
  sessionMode,
  sessionSummary,
  onSessionModeChange,
  onSessionSummaryChange,
  onProduct,
  miss,
  onMiss,
  onRescan,
  onPickMiss,
  onManual,
  onOpenImport,
  onViewBottle,
  onFinishNavigate
}: {
  visible: boolean;
  sessionMode: ShelfSessionMode;
  sessionSummary: ScanSessionSummaryState | null;
  onSessionModeChange: (mode: ShelfSessionMode) => void;
  onSessionSummaryChange: (summary: ScanSessionSummaryState | null) => void;
  onProduct: (result: ScanResult) => Promise<ScanReviewOutcome>;
  miss: ScanResult | null;
  onMiss: (result: ScanResult) => void;
  onRescan: () => void;
  onPickMiss: (hit: BottleSearchHit, upc: string) => Promise<void>;
  onManual: (table: ScanModuleId, upc: string) => void;
  onOpenImport: () => void;
  onViewBottle: (table: "spirits" | "packaged_beer" | "wines", id: number) => void;
  onFinishNavigate: (target: string) => void;
}) {
  const surface = scanTabSurface(sessionMode, Boolean(miss));
  const [singleScanOpen, setSingleScanOpen] = useState(false);
  const [pendingInitialScan, setPendingInitialScan] = useState<{ code: string; scannedAt: number } | null>(null);
  const landingWedgeRef = useRef(createBluetoothWedgeState());

  useEffect(() => {
    if (!visible || surface !== "landing" || singleScanOpen || miss) {
      landingWedgeRef.current = createBluetoothWedgeState();
      return;
    }

    function handleLandingKeyDown(event: KeyboardEvent) {
      if (isEditableTarget(event.target as HTMLElement | null)) return;
      const now = Date.now();
      const { nextState, outcome } = consumeBluetoothKeyEvent(landingWedgeRef.current, {
        key: event.key,
        ctrlKey: event.ctrlKey,
        altKey: event.altKey,
        metaKey: event.metaKey,
        now
      });
      landingWedgeRef.current = nextState;

      if (outcome.kind === "suppressed") {
        event.preventDefault();
        event.stopPropagation();
        return;
      }

      if (outcome.kind === "scan") {
        event.preventDefault();
        event.stopPropagation();
        saveScanInputMode("bluetooth");
        onRescan();
        onSessionSummaryChange(null);
        setPendingInitialScan({ code: outcome.code, scannedAt: now });
        onSessionModeChange("active");
      }
    }

    window.addEventListener("keydown", handleLandingKeyDown, true);
    return () => {
      window.removeEventListener("keydown", handleLandingKeyDown, true);
    };
  }, [visible, surface, singleScanOpen, miss, onRescan, onSessionModeChange, onSessionSummaryChange]);

  if (surface === "summary" && sessionSummary) {
    return <ScanSessionSummary
      summary={sessionSummary}
      onClose={() => {
        onSessionModeChange("idle");
        onSessionSummaryChange(null);
        onFinishNavigate("spirits");
      }}
      onOpenMaintenance={() => {
        onSessionModeChange("idle");
        onSessionSummaryChange(null);
        onOpenImport();
      }}
    />;
  }

  if (surface === "session") {
    return <ScanSession
      paused={!visible}
      initialScan={pendingInitialScan}
      onInitialScanConsumed={() => setPendingInitialScan(null)}
      onFinish={(summary) => {
        setPendingInitialScan(null);
        onSessionSummaryChange(summary);
        onSessionModeChange("summary");
      }}
      onReview={() => {
        // Explicit exit to Import Review — keep session active so Scan restores it.
        onOpenImport();
      }}
      onViewBottle={onViewBottle}
    />;
  }

  return <>
    <PageTitle
      eyebrow="VAULT TOOLS"
      title="Scan a bottle."
      subtitle="Start a shelf scan (or pull your Bluetooth / USB scanner trigger) to keep adding bottles without leaving the scan screen."
    />
    <section className="settings-card scan-session-launch">
      <span className="eyebrow">SHELF SCAN</span>
      <h3>Start shelf scan</h3>
      <p>Scan → add to inventory → next bottle. Existing bottles prompt inline so you can add 1 or more without leaving the scanner.</p>
      <button
        type="button"
        className="primary"
        onClick={() => {
          onRescan();
          setSingleScanOpen(false);
          onSessionSummaryChange(null);
          onSessionModeChange("active");
        }}
      >
        <ScanBarcode size={17}/> Start shelf scan
      </button>
    </section>

    <div className="scan-landing-tools">
      <section className="scan-landing-single">
        <span className="eyebrow">SINGLE SCAN</span>
        <h3>{miss ? "Look it up." : "One bottle at a time"}</h3>
        <p>
          {miss
            ? missMessage(miss.reason ?? "no_catalog", miss.upc, miss.variants)
            : "Opens a bottle’s detail or review form after one read without auto-adding to inventory."}
        </p>
        {miss
          ? <ImportReview
              focusUpc={miss.upc}
              liveMiss={miss}
              onConfirmHit={onProduct}
              onManual={onManual}
              onSearchPick={onPickMiss}
              onRescan={onRescan}
            />
          : singleScanOpen
            ? <>
                {visible ? <Scanner onProduct={onProduct} onMiss={onMiss}/> : null}
                <button type="button" className="secondary" onClick={() => setSingleScanOpen(false)}>
                  Close single-bottle lookup
                </button>
              </>
            : <button type="button" className="secondary" onClick={() => setSingleScanOpen(true)}>
                Open single-bottle lookup
              </button>}
      </section>

      <section className="scan-landing-import">
        <div>
          <span className="eyebrow">VAULT TOOLS</span>
          <strong>Import review</strong>
          <p>Review unresolved lookups, CSV imports, and skipped UPCs — separate from the camera scanner.</p>
        </div>
        <button type="button" className="secondary" onClick={onOpenImport}>
          <Upload size={16}/> Import review
        </button>
      </section>
    </div>

    <InventoryRecountCard/>
  </>;
}

function Inventory({ module, admin, scanDraft, finishScanReview, openScanner, openItem, onOpenItemConsumed, seedCreate, onSeedConsumed, onPutOnTap, ensureCollection, openBreweryLab }: {
  module: Module; admin: boolean; scanDraft?: ScanDraft; finishScanReview: (outcome: ScanReviewOutcome) => void; openScanner: () => void;
  openItem?: Item; onOpenItemConsumed?: () => void;
  seedCreate?: Item; onSeedConsumed?: () => void; onPutOnTap?: (item: Item) => void;
  openBreweryLab?: () => void;
  /** Safety net: keep/return the user on this module's collection after closing detail. */
  ensureCollection?: () => void;
}) {
  const { brewfatherConfigured, taplistIoConfigured } = useHouse();
  const [items,setItems] = useState<Item[]>([]);
  const [search,setSearch] = useState("");
  const [editing,setEditing] = useState<Item | null | undefined>();
  const [viewing,setViewing] = useState<Item>();
  const [finderOpen,setFinderOpen] = useState(false);
  const [loadError,setLoadError] = useState("");
  const [loading,setLoading] = useState(true);
  const [taps,setTaps] = useState<Item[]>([]);
  const [syncing,setSyncing] = useState(false);
  const openedScanKey = useRef<number | undefined>(undefined);
  const detailOriginRef = useRef<string>(module.id);
  const savedScrollRef = useRef(0);
  const viewingRef = useRef<Item | undefined>(undefined);
  viewingRef.current = viewing;
  const load = useCallback(() => {
    setLoadError("");
    setLoading(true);
    return api<Item[]>(`/inventory/${module.id}`).then((rows) => {
      setItems(rows);
      setLoading(false);
    }).catch((err) => {
      setLoadError(err instanceof Error ? err.message : "Could not load this section.");
      setLoading(false);
    });
  }, [module.id]);
  const syncFromBrewfather = useCallback(async (force = false) => {
    setSyncing(true);
    let syncError = "";
    try {
      await api("/brews/sync", { method: "POST", body: JSON.stringify({ force }) });
    } catch (err) {
      if (force) syncError = err instanceof Error ? err.message : "Could not sync Brewfather.";
    }
    await load();
    if (syncError) setLoadError(syncError);
    setSyncing(false);
  }, [load]);
  const syncFromTaplistIo = useCallback(async (force = false) => {
    setSyncing(true);
    let syncError = "";
    try {
      await api("/taps/sync", { method: "POST", body: JSON.stringify({ force }) });
    } catch (err) {
      if (force) syncError = err instanceof Error ? err.message : "Could not sync Taplist.io.";
    }
    await load();
    if (syncError) setLoadError(syncError);
    setSyncing(false);
  }, [load]);
  const openBottleDetail = useCallback((item: Item, originModuleId: string = module.id) => {
    detailOriginRef.current = resolveDetailBackTarget(originModuleId, module.id);
    savedScrollRef.current = window.scrollY;
    setEditing(undefined);
    setViewing(item);
    pushBottleDetailHistory(window.history, module.id, Number(item.id));
  }, [module.id]);
  const closeBottleDetail = useCallback(() => {
    const scrollY = savedScrollRef.current;
    setViewing(undefined);
    onOpenItemConsumed?.();
    syncHistoryAfterClosingDetail(window.history, module.id);
    // Deterministic in-app Back: remain on the natural/origin collection, never Dashboard.
    resolveDetailBackTarget(detailOriginRef.current, module.id);
    ensureCollection?.();
    requestAnimationFrame(() => {
      window.scrollTo(0, scrollY);
    });
  }, [ensureCollection, module.id, onOpenItemConsumed]);
  useEffect(() => {
    // Load collection data. Do NOT clear card-opened viewing when openItem is absent —
    // that wiped in-collection detail whenever load identity refreshed.
    if (admin && module.id === "brews" && brewfatherConfigured) void syncFromBrewfather(false);
    else if (admin && module.id === "taps" && taplistIoConfigured) void syncFromTaplistIo(false);
    else void load();
  }, [admin, module.id, brewfatherConfigured, taplistIoConfigured, load, syncFromBrewfather, syncFromTaplistIo]);
  useEffect(() => {
    if (!openItem) return;
    openBottleDetail(openItem, module.id);
  }, [openItem, module.id, openBottleDetail]);
  useEffect(() => {
    const onPopState = (event: PopStateEvent) => {
      if (!viewingRef.current) return;
      if (!shouldCloseDetailOnPopState(event.state, module.id)) return;
      const scrollY = savedScrollRef.current;
      setViewing(undefined);
      onOpenItemConsumed?.();
      ensureCollection?.();
      requestAnimationFrame(() => {
        window.scrollTo(0, scrollY);
      });
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, [ensureCollection, module.id, onOpenItemConsumed]);
  useEffect(() => {
    return () => {
      // Explicit tab/nav changes unmount Inventory; drop stale detail history without history.back().
      syncHistoryAfterClosingDetail(window.history, module.id);
    };
  }, [module.id]);
  useEffect(() => {
    if (module.id !== "brews") {
      setTaps([]);
      return;
    }
    api<Item[]>("/inventory/taps").then(setTaps).catch(() => setTaps([]));
  }, [module.id, items]);
  useEffect(() => {
    if (!seedCreate) return;
    if (module.id === "taps" && items.length === 0) return;
    if (module.id === "taps") {
      const num = Number(seedCreate.tap_number);
      const slot = items.find((row) => Number(row.tap_number) === num) ?? items.find(isTapEmpty) ?? items[0];
      setViewing(undefined);
      setEditing({ ...slot, ...seedCreate, id: slot?.id ?? seedCreate.id } as Item);
    } else {
      setViewing(undefined);
      setEditing({ ...seedCreate, id: 0 } as Item);
    }
    onSeedConsumed?.();
  }, [seedCreate, items, onSeedConsumed, module.id]);
  useEffect(() => {
    if (!scanDraft || openedScanKey.current === scanDraft.key) return;
    openedScanKey.current = scanDraft.key;
    if (scanDraft.mode === "view") {
      openBottleDetail({ id: itemId(scanDraft.values), ...scanDraft.values } as Item, module.id);
      finishScanReview("viewed");
      return;
    }
    if (!admin) return;
    setViewing(undefined);
    setEditing({ ...scanDraft.values, id: scanDraft.mode === "edit" ? itemId(scanDraft.values) : 0 } as Item);
  }, [admin, scanDraft, finishScanReview]);
  const [maker,setMaker] = useState("All");
  const [kind,setKind] = useState("All");
  const [tag,setTag] = useState("All");
  const [flavor,setFlavor] = useState("All");
  const [avail,setAvail] = useState("All");
  const supportsShelfAvailability = module.id === "spirits" || module.id === "wines" || module.id === "packaged_beer";
  useEffect(() => {
    if (!admin && avail === "zero") setAvail("All");
  }, [admin, avail]);
  useEffect(() => {
    setAvail("All");
  }, [module.id]);
  // PR152: the Bottle Library (spirits) derives canonical Guest-facing flavor
  // facets and uses flavor-aware, multi-word search + availability. Other
  // modules keep the existing simple filter behavior.
  const isBottleLibrary = module.id === "spirits";
  const derivedFlavorsById = useMemo(() => {
    const map = new Map<number, string[]>();
    if (isBottleLibrary) for (const item of items) map.set(Number(item.id), resolveSpiritDisplayFlavors(item));
    return map;
  }, [items, isBottleLibrary]);
  // Flavor options are constrained by Family (and Availability) but not by the
  // currently selected Flavor — avoids empty/irrelevant facet choices.
  const spiritFlavorOptions = useMemo(() => {
    if (!isBottleLibrary) return [];
    return spiritFlavorFacetOptions({
      items,
      flavorsById: derivedFlavorsById,
      family: kind,
      familyKey: module.kindKey,
      availability: avail,
      isAvailable: spiritIsAvailable,
      isZeroStock: (item) => isZeroStockShelfItem("spirits", item)
    });
  }, [items, derivedFlavorsById, isBottleLibrary, kind, avail, module.kindKey]);
  useEffect(() => {
    if (!isBottleLibrary) return;
    const next = coerceSpiritFlavorSelection(flavor, spiritFlavorOptions);
    if (next !== flavor) setFlavor(next);
  }, [isBottleLibrary, flavor, spiritFlavorOptions]);
  const makers = ["All", ...uniqueValues(items, module.makerKey)];
  const kinds = ["All", ...(module.id === "wines" ? uniqueWineKinds(items) : uniqueValues(items, module.kindKey))];
  const tags = ["All", ...uniqueItemLists(items, "tags")];
  const flavors = isBottleLibrary ? ["All", ...spiritFlavorOptions] : ["All", ...uniqueItemLists(items, "flavors")];
  const filtered = items.filter((item) => {
    if (isBottleLibrary) {
      const derived = derivedFlavorsById.get(Number(item.id)) ?? [];
      if (search.trim() && !matchesBottleSearch(bottleSearchHaystack(item, derived), search)) return false;
      if (kind !== "All" && String(item[module.kindKey] ?? "") !== kind) return false;
      if (flavor !== "All" && !derived.some((value) => value.toLowerCase() === flavor.toLowerCase())) return false;
      if (avail !== "All") {
        if (avail === "zero") {
          if (admin && !isZeroStockShelfItem("spirits", item)) return false;
        } else {
          const available = spiritIsAvailable(item);
          if (avail === "available" && !available) return false;
          if (avail === "out" && available) return false;
        }
      }
      return true;
    }
    const haystack = JSON.stringify(item).toLowerCase();
    if (search && !haystack.includes(search.toLowerCase())) return false;
    if (maker !== "All" && String(item[module.makerKey] ?? "") !== maker) return false;
    if (kind !== "All") {
      if (module.id === "wines") {
        const label = wineKindLabel(String(item.type ?? ""), String(item.style ?? ""));
        if (String(item.type ?? "") !== kind && label !== kind) return false;
      } else if (String(item[module.kindKey] ?? "") !== kind) return false;
    }
    if (tag !== "All" && !parseList(item.tags).some((value) => value.toLowerCase() === tag.toLowerCase())) return false;
    if (flavor !== "All" && !parseList(item.flavors).some((value) => value.toLowerCase() === flavor.toLowerCase())) return false;
    if (supportsShelfAvailability && !shelfItemMatchesAvailability(module.id, item, avail, admin)) return false;
    return true;
  });
  const activeFilters = isBottleLibrary
    ? kind !== "All" || flavor !== "All" || avail !== "All" || Boolean(search.trim())
    : maker !== "All" || kind !== "All" || tag !== "All" || flavor !== "All" || (supportsShelfAvailability && avail !== "All") || Boolean(search.trim());
  function clearFilters() {
    setSearch(""); setMaker("All"); setKind("All"); setTag("All"); setFlavor("All"); setAvail("All");
  }
  async function remove(id:number) {
    if (!confirm("Remove this item from the vault? Its enrichment history and unused lookup cache will also be cleared.")) return;
    try {
      await api(`/inventory/${module.id}/${id}`,{method:"DELETE"});
      setViewing(undefined);
      await load();
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : "Could not remove this item.");
    }
  }
  async function clearTap(item: Item) {
    if (!confirm("Clear this tap back to None?")) return;
    await api(`/inventory/taps/${item.id}`, { method: "PUT", body: JSON.stringify(emptyTapBeerFields()) });
    setViewing(undefined);
    load();
  }
  const listed = module.id === "taps"
    ? [...filtered].sort((a, b) => Number(a.tap_number) - Number(b.tap_number))
    : module.id === "brews"
      ? [...filtered].sort(compareBrews)
      : module.id === "packaged_beer"
        ? [...filtered].sort((a, b) => compareBottleCollectionByName("packaged_beer", a, b))
        : module.id === "spirits"
          ? [...filtered].sort((a, b) => compareBottleCollectionByName("spirits", a, b))
          : module.id === "wines"
            ? [...filtered].sort((a, b) => compareBottleCollectionByName("wines", a, b))
            : filtered;
  const canFind = ["spirits","packaged_beer","wines","taps","brews"].includes(module.id);
  const brewfatherReady = admin && module.id === "brews" && brewfatherConfigured;
  const taplistIoReady = admin && module.id === "taps" && taplistIoConfigured;
  const emptyActions = admin ? <>
    {brewfatherReady && <button className="secondary" disabled={syncing} onClick={() => void syncFromBrewfather(true)}><RefreshCw size={17}/> {syncing ? "Syncing…" : "Sync from Brewfather"}</button>}
    {taplistIoReady && <button className="secondary" disabled={syncing} onClick={() => void syncFromTaplistIo(true)}><RefreshCw size={17}/> {syncing ? "Syncing…" : "Sync from Taplist.io"}</button>}
    {canFind && <button className="secondary" onClick={() => setFinderOpen(true)}><Search size={17}/> {findBeerLabel(module.id)}</button>}
    <button className="primary" onClick={() => setEditing(null)}><Plus/> Add {module.singular}</button>
    <button className="secondary" onClick={openScanner}><Search size={17}/> Scan bottle</button>
  </> : undefined;
  const emptyText = brewfatherReady
    ? "Sync batches from Brewfather, or add one by hand."
    : admin ? `Add your first ${module.singular.toLowerCase()} to begin.` : "Nothing on the shelf in this section yet.";
  const emptyTitle = module.id === "spirits"
    ? "Nothing on the shelf yet"
    : `No ${module.label.toLowerCase()} yet`;
  const activeBottleFacets = isBottleLibrary
    ? [kind !== "All" ? kind : null, flavor !== "All" ? flavor : null].filter(Boolean).join(" · ")
    : "";
  const filteredEmptyText = isBottleLibrary
    ? `No bottles match ${activeBottleFacets ? activeBottleFacets : "those filters"}. Try clearing a filter to see the full shelf.`
    : `Nothing in ${module.label.toLowerCase()} matches those filters.`;
  const viewState = inventoryViewState({
    loading,
    error: loadError,
    itemCount: items.length,
    filteredCount: filtered.length
  });

  if (viewing) {
    return <BottleDetail
      module={module}
      item={viewing}
      admin={admin}
      onBack={closeBottleDetail}
      onEdit={() => { setEditing(viewing); closeBottleDetail(); }}
      onDelete={() => module.id === "taps" ? clearTap(viewing) : remove(viewing.id)}
      onUpdated={(next) => { setViewing(next); load(); }}
      onPutOnTap={onPutOnTap ? () => onPutOnTap(viewing) : undefined}
      tapNumbers={module.id === "brews" ? tapsForBatch(taps, viewing.batch_name) : []}
    />;
  }

  return <>
    <PageTitle eyebrow={module.label.toUpperCase()} title={module.title} subtitle={module.subtitle}/>
    <div className="toolbar">
      <label className="search"><Search/><input value={search} onChange={(e)=>setSearch(e.target.value)} placeholder={`Filter ${module.label.toLowerCase()}…`}/></label>
      {admin && <div className="toolbar-actions">
        {brewfatherReady && <button className="secondary" disabled={syncing} onClick={() => void syncFromBrewfather(true)}><RefreshCw size={17}/> {syncing ? "Syncing…" : "Sync now"}</button>}
        {taplistIoReady && <button className="secondary" disabled={syncing} onClick={() => void syncFromTaplistIo(true)}><RefreshCw size={17}/> {syncing ? "Syncing…" : "Sync Taplist.io"}</button>}
        {canFind && <button className="secondary" onClick={() => setFinderOpen(true)}><Search size={17}/> {findBeerLabel(module.id)}</button>}
        {module.id !== "taps" && <button className="primary" onClick={() => setEditing(null)}><Plus/> Add {module.singular}</button>}
      </div>}
    </div>
    {items.length > 0 && !loading && (isBottleLibrary ? <div className="filter-row bottle-filter-row">
      <select value={kind} onChange={(e)=>setKind(e.target.value)} aria-label="Filter by family">{kinds.map((value)=><option key={value} value={value}>{value === "All" ? "All families" : value}</option>)}</select>
      <select value={flavor} onChange={(e)=>setFlavor(e.target.value)} aria-label="Filter by flavor">{flavors.map((value)=><option key={value} value={value}>{value === "All" ? "All flavors" : value}</option>)}</select>
      <select value={avail} onChange={(e)=>setAvail(e.target.value)} aria-label="Filter by availability">
        <option value="All">Any availability</option>
        <option value="available">On the shelf</option>
        <option value="out">Out of stock</option>
        {admin && <option value="zero">0 in stock</option>}
      </select>
      {activeFilters && <button type="button" className="secondary" onClick={clearFilters}>Clear</button>}
    </div> : <div className="filter-row">
      <select value={maker} onChange={(e)=>setMaker(e.target.value)} aria-label="Filter by maker">{makers.map((value)=><option key={value} value={value}>{value === "All" ? "All makers" : value}</option>)}</select>
      <select value={kind} onChange={(e)=>setKind(e.target.value)} aria-label="Filter by type">{kinds.map((value)=><option key={value} value={value}>{value === "All" ? (module.id === "wines" ? "All wine types" : "All styles") : value}</option>)}</select>
      <select value={tag} onChange={(e)=>setTag(e.target.value)} aria-label="Filter by tag">{tags.map((value)=><option key={value} value={value}>{value === "All" ? "All tags" : `#${value}`}</option>)}</select>
      <select value={flavor} onChange={(e)=>setFlavor(e.target.value)} aria-label="Filter by flavor">{flavors.map((value)=><option key={value} value={value}>{value === "All" ? "All flavors" : value}</option>)}</select>
      {supportsShelfAvailability && <select value={avail} onChange={(e)=>setAvail(e.target.value)} aria-label="Filter by availability">
        <option value="All">Any availability</option>
        <option value="available">On the shelf</option>
        <option value="out">Out of stock</option>
        {admin && <option value="zero">0 in stock</option>}
      </select>}
      {activeFilters && <button type="button" className="secondary" onClick={clearFilters}>Clear</button>}
    </div>)}
    {viewState === "error" ? <div className="ai-error load-error"><CircleAlert/><div><strong>Could not load this section</strong><span>{loadError}</span></div><button className="secondary" onClick={() => load()}>Retry</button></div> :
    viewState === "loading" ? (module.id === "spirits"
      ? <SpiritShelfSkeleton/>
      : <div className="inventory-loading" aria-busy="true" aria-label={`Loading ${module.label}`}><span>Loading {module.label.toLowerCase()}…</span></div>) :
    viewState === "empty" ? <Empty icon={module.icon} title={emptyTitle} text={emptyText} actions={emptyActions}/> :
    viewState === "filtered-empty" ? <Empty icon={module.icon} title="No matches" text={filteredEmptyText}/> :
      <div className="inventory-grid">{listed.map((item) => {
        const brewTaps = module.id === "brews" ? tapsForBatch(taps, item.batch_name) : [];
        const brewAbvText = module.id === "brews" ? brewAbvDisplay(item) : "";
        const archived = module.id === "brews" && normalizeBrewStatus(item.status) === "Archived";
        if (module.id === "taps") {
          return <TapInventoryCard
            key={item.id}
            item={item}
            admin={admin}
            taps={items}
            onOpenDetail={() => openBottleDetail(item, module.id)}
            onEdit={() => setEditing(item)}
            onUpdated={(next) => setItems((current) => current.map((row) => Number(row.id) === Number(next.id) ? next : row))}
            onTapsReassigned={(next) => {
              setItems(next);
              setViewing((current) => {
                if (!current) return current;
                return next.find((row) => Number(row.id) === Number(current.id)) ?? current;
              });
            }}
            onClearTap={() => { void clearTap(item); }}
            onOpenBreweryLab={openBreweryLab}
          />;
        }
        if (module.id === "spirits") {
          return <SpiritInventoryCard
            key={item.id}
            item={item}
            admin={admin}
            onOpenDetail={() => openBottleDetail(item, module.id)}
            onEdit={() => setEditing(item)}
            onUpdated={(next) => setItems((current) => current.map((row) => Number(row.id) === Number(next.id) ? next : row))}
          />;
        }
        // Guest inventory responses redact counts and send coarse out_of_stock.
        const outOfStock = typeof item.out_of_stock === "boolean"
          ? item.out_of_stock
          : (module.id === "packaged_beer" && packagedCount(item.count) <= 0)
            || (module.id === "spirits" && isSpiritEmpty(item))
            || (module.id === "wines" && Math.max(0, Math.floor(Number(item.bottle_count ?? 0))) <= 0);
        const blocked = Number(item.blocked_from_ordering ?? 0) === 1;
        return <button type="button" className={`inventory-card inventory-card-button${module.id === "taps" && isTapEmpty(item) ? " empty-tap" : ""}${archived ? " archived-brew" : ""}${outOfStock ? " out-of-stock" : ""}${blocked ? " blocked-bottle" : ""}`} key={item.id} onClick={() => openBottleDetail(item, module.id)}>
        {blocked && <span className="blocked-ribbon">{BLOCKED_RIBBON_LABEL}</span>}
        <div className="card-icon">{(() => {
          // Same precedence as bottle detail: server-derived display_image_url
          // (user shelf → accepted enrichment) then legacy image_url fallback.
          const cardImage = String(item.display_image_url ?? item.image_url ?? "").trim();
          return cardImage ? <img src={cardImage} alt=""/> : <module.icon/>;
        })()}</div>
        <div className="card-content"><span className="eyebrow">{module.id === "taps" ? `TAP ${item.tap_number}` : String(item[module.secondary] ?? item.style ?? "")}</span><h3>{module.id === "taps" ? tapTitle(item) : String(item[module.primary] ?? "Untitled")}</h3>
          <div className="meta">
            {module.id === "taps" && isTapEmpty(item) ? <span>Nothing pouring</span> : null}
            {module.id === "taps" && !isTapEmpty(item) && item.maker ? <span>{String(item.maker)}</span> : null}
            {displayCanonicalFamily(String(item.category ?? "")) ? <span>{displayCanonicalFamily(String(item.category ?? ""))}</span> : null}
            {displayCanonicalType(String(item.sub_category ?? "")) ? <span>{displayCanonicalType(String(item.sub_category ?? ""))}</span> : null}
            {module.id === "wines"
              ? (wineKindLabel(String(item.type ?? ""), String(item.style ?? "")) ? <span>{wineKindLabel(String(item.type ?? ""), String(item.style ?? ""))}</span> : null)
              : module.id !== "taps" && item.style ? <span>{String(item.style)}</span> : null}
            {module.id === "taps" && !isTapEmpty(item) && item.style ? <span>{String(item.style)}</span> : null}
            {module.id === "wines" && item.sweetness != null && String(item.sweetness).trim() !== ""
              ? <span>{migrateWineSweetnessValue(item.sweetness, String(item.type ?? ""), String(item.style ?? ""))}</span>
              : null}
            {module.id === "brews" && brewAbvText ? <span>{brewAbvText}% ABV</span>
              : item.abv && !(module.id === "taps" && isTapEmpty(item)) ? <span>{item.abv}% ABV</span> : null}
            {item.status ? <span>{normalizeBrewStatus(item.status)}</span> : null}
            {brewTaps.length ? <span>{onTapLabel(brewTaps)}</span> : null}
            {module.id === "brews" && parseList(item.hops).slice(0,3).map((value) => <span key={`hop-${value}`}>{value}</span>)}
            {module.id === "brews" && parseList(item.flavors).slice(0,3).map((value) => <span key={`flavor-${value}`}>{value}</span>)}
            {module.id !== "taps" && module.id !== "brews" && module.id !== "packaged_beer" && item.tap_number != null && String(item.tap_number).trim() !== "" ? <span>Tap {item.tap_number}</span> : null}
            {!admin && outOfStock ? <span className="stock-chip">Out of stock</span> : null}
            {admin && item.bottle_count != null && module.id !== "packaged_beer" ? <span className="stock-chip">{item.bottle_count} bottles</span> : null}
            {admin && module.id === "spirits" ? <span className="stock-chip">{spiritStockLabel(item.stock_count)}</span> : null}
            {admin && module.id === "packaged_beer" ? <span className="stock-chip">{packagedStockLabel(item.count, item.vessel)}</span> : admin && item.count != null ? <span className="stock-chip">{item.count} packaged</span> : null}
            {admin && item.upc ? <span>UPC {String(item.upc)}</span> : null}
            {parseList(item.tags).slice(0,3).map((value) => <span key={value}>#{value}</span>)}
            {scoreLabel(item.vote_score as number | null, Number(item.vote_total)) ? <span>{scoreLabel(item.vote_score as number | null, Number(item.vote_total))}</span> : null}
          </div>
          {module.id === "spirits" && (() => {
            const pct = spiritGaugePct(item, admin);
            if (pct == null) return null;
            return <div className="fill"><span style={{width:`${pct}%`}}/><small>{fillStopLabel(pct)}</small></div>;
          })()}
          {module.id === "taps" && !isTapEmpty(item) && (() => {
            const gauge = tapGaugeForDisplay(item, admin, DEFAULT_KEG_L);
            if (!gauge) return null;
            return <div className="fill"><span style={{width:`${gauge.pct}%`}}/><small>{gauge.label}</small></div>;
          })()}
          {module.id === "brews" && <BrewPipeline status={String(item.status ?? "")}/>}
        </div>{admin && <div className="card-actions" onClick={(e)=>e.stopPropagation()}><button className="icon-button" aria-label={`Settings for ${item.name || "item"}`} onClick={() => setEditing(item)}><Settings size={17}/></button>{module.id !== "taps" && <button className="icon-button danger" aria-label={`Delete ${item.name || "item"}`} onClick={() => remove(item.id)}><Trash2 size={17}/></button>}</div>}
      </button>;
      })}</div>}
    {finderOpen && <BottleFinder module={module} onClose={() => setFinderOpen(false)} onPick={(values) => {
      setFinderOpen(false);
      if (module.id === "taps") {
        const slot = listed.find(isTapEmpty) ?? items[0];
        setEditing({ ...slot, ...values, id: slot?.id ?? 0, tap_number: slot?.tap_number ?? firstEmptyTapNumber(items), keg_size_l: slot?.keg_size_l ?? values.keg_size_l } as Item);
      } else {
        setEditing({id:0,...values} as Item);
      }
    }}/>}
    {editing !== undefined && <ItemForm module={module} item={editing} review={Boolean(scanDraft)} source={scanDraft?.source} close={() => { setEditing(undefined); if(scanDraft)finishScanReview("cancelled"); }} saved={() => { setEditing(undefined); setViewing(undefined); load(); if(scanDraft)finishScanReview("saved"); }}/>}
  </>;
}

function BottleDetail({ module, item, admin, onBack, onEdit, onDelete, onUpdated, onPutOnTap, tapNumbers }:{
  module: Module; item: Item; admin: boolean; onBack: () => void; onEdit: () => void; onDelete: () => void; onUpdated?: (item: Item) => void; onPutOnTap?: () => void; tapNumbers?: number[];
}) {
  const flavors = parseList(item.flavors);
  const hops = parseList(item.hops);
  const tags = parseList(item.tags);
  const skip = new Set(["notes", "tasting_notes", "flavors", "tags", "hops", "image_url", "sweetness", "body", "drink_by_date", "remaining_l", "keg_size_l", "status", "calculated_abv", "count", "fill_level", "stock_count", module.primary]);
  // Guests get product metadata only — UPC / raw inventory counts stay Keeper-facing.
  if (!admin) {
    skip.add("upc");
    skip.add("bottle_count");
  }
  const wineKind = module.id === "wines" ? wineKindLabel(String(item.type ?? ""), String(item.style ?? "")) : "";
  const wineSweetness = module.id === "wines"
    ? migrateWineSweetnessValue(item.sweetness, String(item.type ?? ""), String(item.style ?? ""))
    : "";
  const drinkBy = module.id === "wines" ? String(item.drink_by_date ?? "").slice(0, 10) : "";
  const overdue = module.id === "wines" && wineDrinkByOverdue(item);
  const bottlesLeft = Number(item.bottle_count ?? 0);
  const packagedLeft = packagedCount(item.count);
  const packagedLabel = module.id === "packaged_beer" ? packagedStockLabel(item.count, item.vessel) : "";
  const spiritFill = module.id === "spirits" ? nearestFillStop(item.fill_level) : 0;
  const nextSpirit = module.id === "spirits" ? openNextSpirit(item) : null;
  const kegSize = Number(item.keg_size_l || DEFAULT_KEG_L);
  const kegLeft = Number(item.remaining_l ?? 0);
  const kegPints = pintsRemaining(kegLeft);
  const brewStatus = module.id === "brews" ? normalizeBrewStatus(item.status) : "";
  const brewNext = module.id === "brews" ? nextBrewStatus(item.status) : null;
  const brewAbvText = module.id === "brews" ? brewAbvDisplay(item) : "";
  const onTap = onTapLabel(tapNumbers ?? []);
  const [actionError, setActionError] = useState("");
  const [acting, setActing] = useState(false);
  const [findDrinkOpen, setFindDrinkOpen] = useState(false);
  async function patchItem(payload: Record<string, unknown>, failed: string) {
    if (!admin || acting) return;
    setActing(true);
    setActionError("");
    try {
      const next = await api<Item>(`/inventory/${module.id}/${item.id}`, {
        method: "PUT",
        body: JSON.stringify(payload)
      });
      onUpdated?.(next);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : failed);
    } finally {
      setActing(false);
    }
  }
  async function drinkOne() {
    if (module.id === "wines" && bottlesLeft > 0) {
      await patchItem({ bottle_count: bottlesLeft - 1 }, "Could not drink one");
      return;
    }
    if (module.id === "packaged_beer" && packagedLeft > 0) {
      await patchItem({ count: drinkOnePackaged(item.count) }, "Could not drink one");
    }
  }
  async function pourDrink() {
    if (module.id !== "spirits" || spiritFill <= 0) return;
    await patchItem({ fill_level: pourSpirit(item.fill_level) }, "Could not pour a drink");
  }
  async function openNextBottle() {
    if (!nextSpirit) return;
    await patchItem(nextSpirit, "Could not open the next bottle");
  }
  async function pourPintNow() {
    if (module.id !== "taps" || kegLeft <= 0) return;
    await patchItem({ remaining_l: pourPint(kegLeft) }, "Could not pour a pint");
  }
  async function advanceBrew() {
    if (module.id !== "brews" || !brewNext) return;
    await patchItem({ status: brewNext }, "Could not advance this batch");
  }
  async function archiveBrew() {
    if (module.id !== "brews") return;
    await patchItem({ status: brewStatus === "Archived" ? "Ready to Keg" : "Archived" }, "Could not update archive status");
  }
  return (
    <section className="bottle-detail">
      <button type="button" className="secondary back-button" onClick={onBack} aria-label={`Back to ${module.label}`}><ArrowLeft size={17}/> Back to {module.label}</button>
      <div className="bottle-detail-hero">
        <div className="bottle-detail-image">
          {(() => {
            const heroImage = String(item.display_image_url ?? item.image_url ?? "").trim();
            return heroImage
              ? <img src={heroImage} alt={String(item[module.primary] ?? "")}/>
              : <module.icon size={64}/>;
          })()}
        </div>
        <div>
          <span className="eyebrow">{module.id === "taps" ? `TAP ${item.tap_number}` : String(item[module.makerKey] ?? item[module.secondary] ?? item.category ?? item.style ?? module.label)}</span>
          {Number(item.blocked_from_ordering ?? 0) === 1 && <span className="blocked-ribbon detail-ribbon">{BLOCKED_RIBBON_LABEL}</span>}
          <h1>{module.id === "taps" ? tapTitle(item) : String(item[module.primary] ?? "Untitled")}</h1>
          <div className="meta">
            {module.id === "taps" && isTapEmpty(item) ? <span>Nothing pouring</span> : null}
            {module.id === "taps" && !isTapEmpty(item) && item.maker ? <span>{String(item.maker)}</span> : null}
            {displayCanonicalFamily(String(item.category ?? "")) ? <span>{displayCanonicalFamily(String(item.category ?? ""))}</span> : null}
            {displayCanonicalType(String(item.sub_category ?? "")) ? <span>{displayCanonicalType(String(item.sub_category ?? ""))}</span> : null}
            {module.id === "wines"
              ? (wineKind ? <span>{wineKind}</span> : null)
              : module.id === "taps" && isTapEmpty(item) ? null
              : item.style ? <span>{String(item.style)}</span> : null}
            {item.abv && !(module.id === "taps" && isTapEmpty(item)) && module.id !== "brews" ? <span>{item.abv}% ABV</span> : null}
            {brewAbvText ? <span>{brewAbvText}% ABV</span> : null}
            {item.volume_ml ? <span>{item.volume_ml} ml</span> : null}
            {onTap ? <span>{onTap}</span> : null}
            {module.id !== "taps" && module.id !== "brews" && module.id !== "packaged_beer" && item.tap_number != null && String(item.tap_number).trim() !== "" ? <span>Tap {item.tap_number}</span> : null}
            {admin && module.id === "spirits" ? <span>{spiritStockLabel(item.stock_count)}</span> : admin && item.stock_count != null ? <span>{item.stock_count} bottles</span> : null}
            {admin && item.bottle_count != null && module.id !== "packaged_beer" ? <span>{item.bottle_count} bottles</span> : null}
            {admin && packagedLabel ? <span>{packagedLabel}</span> : admin && item.count != null && module.id !== "packaged_beer" ? <span>{item.count} packaged</span> : null}
            {admin && item.upc ? <span>UPC {String(item.upc)}</span> : null}
            {tags.map((value) => <span key={value}>#{value}</span>)}
          </div>
          {!(module.id === "taps" && isTapEmpty(item)) && <BottleVotes table={module.id} itemId={item.id}/>}
          {(moduleSupportsFindDrink(module.id) || admin) && <div className="bottle-detail-actions">
            {moduleSupportsFindDrink(module.id) && (
              <div className="bottle-detail-guest-actions">
                <button type="button" className="primary find-drink-cta" onClick={() => setFindDrinkOpen(true)}>
                  <GlassWater size={16}/> Find a drink with this
                </button>
              </div>
            )}
            {admin && (
              <div className="bottle-detail-keeper-actions">
                {(module.id === "wines" || module.id === "packaged_beer") && <button type="button" className="secondary drink-one" disabled={(module.id === "wines" ? bottlesLeft : packagedLeft) <= 0 || acting} onClick={drinkOne}>{acting ? "Saving…" : "Drink one"}</button>}
                {module.id === "spirits" && <button type="button" className="secondary drink-one" disabled={spiritFill <= 0 || acting} onClick={pourDrink}>{acting ? "Pouring…" : "Pour a drink"}</button>}
                {module.id === "spirits" && nextSpirit && <button type="button" className="secondary drink-one" disabled={acting} onClick={openNextBottle}>{acting ? "Opening…" : "Open next"}</button>}
                {module.id === "taps" && !isTapEmpty(item) && <button type="button" className="secondary drink-one" disabled={kegLeft <= 0 || acting} onClick={pourPintNow}>{acting ? "Pouring…" : "Pour a pint"}</button>}
                {module.id === "brews" && brewNext && <button type="button" className="secondary drink-one" disabled={acting} onClick={advanceBrew}>{acting ? "Saving…" : `Advance to ${brewNext}`}</button>}
                {module.id === "brews" && <button type="button" className="secondary" disabled={acting} onClick={archiveBrew}>{acting ? "Saving…" : brewStatus === "Archived" ? "Unarchive" : "Archive"}</button>}
                {onPutOnTap && <button type="button" className="secondary" onClick={onPutOnTap}>Put on tap</button>}
                <button type="button" className="secondary" onClick={onEdit}><Settings size={16}/> {module.id === "taps" && isTapEmpty(item) ? "Put a beer on" : "Edit"}</button>
                {module.id === "taps" && !isTapEmpty(item) && <button type="button" className="secondary danger" onClick={onDelete}>Clear tap</button>}
                {module.id !== "taps" && <button type="button" className="secondary danger" onClick={onDelete}><Trash2 size={16}/> Remove</button>}
              </div>
            )}
          </div>}
          {actionError ? <p className="error">{actionError}</p> : null}
        </div>
      </div>
      <div className="bottle-detail-grid">
        {/* Guest availability uses server-derived availability_pct — never raw fill/remaining/pints. */}
        {!admin && module.id === "taps" && !isTapEmpty(item) && (() => {
          const pct = readAvailabilityPct(item);
          if (pct == null) return null;
          return <div className="full availability-line"><span>POURING NOW</span><strong>{guestTapAvailabilityLabel(pct)}</strong></div>;
        })()}
        {!admin && module.id === "spirits" && (() => {
          const pct = readAvailabilityPct(item);
          if (pct == null) return null;
          return <div className="full availability-line"><span>ON THE SHELF</span><strong>{guestSpiritAvailabilityLabel(pct)}</strong></div>;
        })()}
        {!admin && (module.id === "wines" || module.id === "packaged_beer") && item.out_of_stock === true ? (
          <div className="full availability-line"><span>ON THE SHELF</span><strong>Out of stock</strong></div>
        ) : null}
        {module.id === "wines" && <div className="full"><span>Sweetness</span><WineSweetnessScale type={String(item.type ?? "")} style={String(item.style ?? "")} value={wineSweetness}/></div>}
        {module.id === "wines" && <div><span>Body</span><strong>{wineBodyLabel(item.body)}</strong></div>}
        {module.id === "wines" && drinkBy ? <div><span>Drink by</span><strong>{overdue ? `${drinkBy} · past` : drinkBy}</strong></div> : null}
        {module.id === "brews" && <div className="full"><span>Status</span>
          <BrewStatusScale
            value={brewStatus}
            abv={brewAbvText}
            onTap={onTap}
            onChange={admin ? (status) => { void patchItem({ status }, "Could not update status"); } : undefined}
          />
        </div>}
        {admin && module.id === "taps" && !isTapEmpty(item) && <div className="full">
          <span>Keg remaining</span>
          <div className="fill tap-fill"><span style={{width:`${kegFillPercent(kegLeft, kegSize)}%`}}/><small>{kegLeft <= 0 ? "Kicked" : `${kegPints} pint${kegPints === 1 ? "" : "s"} left · ${kegSizeLabel(kegSize)}`}</small></div>
        </div>}
        {admin && module.id === "spirits" && <div className="full">
          <span>Fill</span>
          <FillLevelScale
            value={item.fill_level}
            onChange={(fill) => { void patchItem({ fill_level: fill }, "Could not update fill"); }}
          />
          <small className="field-hint">{fillStopLabel(item.fill_level)} · {spiritStockLabel(item.stock_count)}</small>
        </div>}
        {admin && module.id === "packaged_beer" && <div className="full">
          <span>In the cold room</span>
          <strong>{packagedLabel}</strong>
        </div>}
        {!(module.id === "taps" && isTapEmpty(item)) && module.fields.filter((field) => !skip.has(field.key) && item[field.key] != null && String(item[field.key]).trim() !== "" && String(item[field.key]) !== "[]").map((field) => (
          <div key={field.key} className={field.type === "textarea" ? "full" : ""}>
            <span>{field.label}</span>
            {field.key === "keg_size_l" ? <strong>{kegSizeLabel(Number(item.keg_size_l))}</strong>
              : field.type === "gravity" ? <strong>{formatGravity(item[field.key]) || String(item[field.key])}</strong>
              : <strong>{String(item[field.key])}</strong>}
          </div>
        ))}
      </div>
      {hops.length > 0 && <div className="detail-chip-block"><span className="eyebrow">HOPS</span><div className="chip-row detail-chips">{hops.map((value) => <span className="chip static" key={value}>{value}</span>)}</div></div>}
      {flavors.length > 0 && <div className="detail-chip-block">{module.id === "brews" ? <span className="eyebrow">FLAVOR PROFILE</span> : null}<div className="chip-row detail-chips">{flavors.map((value) => <span className="chip static" key={value}>{value}</span>)}</div></div>}
      {item.tasting_notes ? <TastingProfileView text={String(item.tasting_notes)} /> : null}
      {item.notes ? <article className="bottle-notes"><span className="eyebrow">CELLAR NOTES</span><p>{String(item.notes)}</p></article> : null}
      {admin && ENRICHMENT_MODULES.has(module.id) ? <EnrichmentPanel table={module.id} itemId={item.id} /> : null}
      {admin && module.id === "taps" && !isTapEmpty(item) ? (
        <CommercialTapEnrichmentPanel
          tapId={Number(item.id)}
          sourceType={String(item.source_type ?? "Commercial")}
          onApplied={() => {
            void (async () => {
              try {
                const rows = await api<Item[]>(`/inventory/taps`);
                const next = rows.find((row) => Number(row.id) === Number(item.id));
                if (next) onUpdated?.(next);
              } catch {
                // Keep current detail if refresh fails; enrichment status still shows.
              }
            })();
          }}
        />
      ) : null}
      {!admin && ENRICHMENT_MODULES.has(module.id) ? (
        <BottlePublicContent
          table={module.id}
          itemId={item.id}
          hasPersonalNotes={Boolean(String(item.tasting_notes ?? "").trim())}
          hasShelfImage={Boolean(String(item.display_image_url ?? item.image_url ?? "").trim())}
        />
      ) : null}
      {!(module.id === "taps" && isTapEmpty(item)) && <GuestReviews table={module.id} itemId={item.id} admin={admin}/>}
      {findDrinkOpen && moduleSupportsFindDrink(module.id) && (
        <FindDrinkWithBottleModal
          module={module}
          item={item}
          admin={admin}
          onClose={() => setFindDrinkOpen(false)}
        />
      )}
    </section>
  );
}

function BottleFinder({ module, onClose, onPick }:{
  module: Module;
  onClose: () => void;
  onPick: (values: Record<string, unknown>) => void;
}) {
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(false);
  const [results, setResults] = useState<BottleSearchHit[]>([]);
  const [error, setError] = useState("");
  const { colaConfigured } = useHouse();
  const catalogHint = colaConfigured ? "and COLA Cloud" : "(catalog search needs COLA_API_KEY on this host)";
  const [status, setStatus] = useState(module.id === "taps" || module.id === "brews" || module.id === "packaged_beer"
    ? `Type at least 2 characters to search packaged beer, the brewery lab, ${catalogHint}.`
    : `Type at least 2 characters to search your vault ${catalogHint}.`);

  useEffect(() => {
    const q = query.trim();
    if (q.length < 2) {
      setResults([]);
      setStatus(module.id === "taps" || module.id === "brews" || module.id === "packaged_beer"
        ? `Type at least 2 characters to search packaged beer, the brewery lab, ${catalogHint}.`
        : `Type at least 2 characters to search your vault ${catalogHint}.`);
      return;
    }
    const timer = window.setTimeout(async () => {
      setLoading(true); setError("");
      try {
        const data = await api<{ results: BottleSearchHit[] }>(`/search/bottles?q=${encodeURIComponent(q)}&table=${encodeURIComponent(module.id)}`);
        const next = data.results.filter((hit) => hitFitsModule(module.id, hit));
        setResults(next);
        setStatus(next.length ? `${next.length} matches` : colaConfigured
          ? "No matches yet — try a brand or bottle name."
          : "Nothing in this vault matched. Catalog search is off until COLA_API_KEY is set on this host.");
      } catch (err) {
        setError(err instanceof Error ? err.message : "Search failed");
      } finally {
        setLoading(false);
      }
    }, 320);
    return () => clearTimeout(timer);
  }, [query, module.id, colaConfigured, catalogHint]);

  async function choose(hit: BottleSearchHit) {
    try {
      setLoading(true);
      onPick(await resolveSuggestion(module, hit));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load bottle details");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true">
      <section className="modal finder-modal">
        <header className="modal-header">
          <div><span className="eyebrow">{module.id === "taps" || module.id === "brews" || module.id === "packaged_beer" ? "FIND A BEER" : "FIND A BOTTLE"}</span><h2>Search and add</h2></div>
          <button type="button" className="icon-button" aria-label="Close search" onClick={onClose}><X/></button>
        </header>
        <label className="search finder-search"><Search/><input autoFocus value={query} onChange={(e)=>setQuery(e.target.value)} placeholder={module.id === "taps" || module.id === "brews" || module.id === "packaged_beer" ? "House IPA, Nugget Nectar…" : "Eagle Rare, Lagavulin, Champagne…"}/></label>
        <p className="scanner-status">{loading ? "Searching…" : status}</p>
        {error && <p className="error">{error}</p>}
        <div className="finder-results">
          {results.map((hit, index) => {
            const name = String(hit.product.name ?? hit.product.product_name ?? hit.product.batch_name ?? "Untitled");
            const brand = String(hit.product.brand ?? hit.product.brands ?? hit.product.brewery ?? hit.product.producer ?? hit.product.maker ?? "");
            const category = String(hit.product.category ?? hit.product.categories ?? hit.product.style ?? hit.product.status ?? "");
            const origin = hit.table === "brews" ? "BREWERY LAB" : hit.source === "vault" ? "IN YOUR VAULT" : "COLA CLOUD";
            return (
              <button type="button" className="finder-result" key={`${hit.source}-${hit.ttb_id ?? hit.product.id ?? index}`} onClick={() => choose(hit)}>
                <div className="card-icon">{hit.product.image_url ? <img src={String(hit.product.image_url)} alt=""/> : <Bottle/>}</div>
                <div>
                  <span className="eyebrow">{origin} · {hit.table.replace("_"," ")}</span>
                  <strong>{name}</strong>
                  <small>{[brand, category].filter(Boolean).join(" · ")}</small>
                </div>
                <ChevronRight size={16}/>
              </button>
            );
          })}
        </div>
      </section>
    </div>
  );
}

function ItemForm({ module,item,review,source,close,saved }:{module:Module;item:Item|null;review?:boolean;source?: LookupSource;close:()=>void;saved:()=>void}) {
  const { keeperName } = useHouse();
  const [form,setForm] = useState<Record<string,unknown>>(() => {
    // Inventory list rows include ephemeral vote_* tallies — never seed the editor with them.
    const raw = { ...(item ?? {}) } as Record<string, unknown>;
    for (const key of Object.keys(raw)) {
      if (key.startsWith("vote_")) delete raw[key];
    }
    const defaults = (item
      ? raw
      : (module.id === "spirits"
      ? { category: "Whiskey", fill_level: 100, stock_count: 1 }
      : module.id === "wines"
        ? { type: "Red", sweetness: defaultSweetnessForWine("Red"), bottle_count: 1, body: 3 }
        : module.id === "taps"
          ? { tap_number: 1, keg_size_l: DEFAULT_KEG_L, remaining_l: 0, source_type: "Commercial", brewery_batch: "" }
          : module.id === "brews"
            ? { status: "Planned" }
            : module.id === "packaged_beer"
              ? { count: 1, vessel: "Can" }
              : {})) as Record<string, unknown>;
    return {
      ...defaults,
      flavors: parseList(item?.flavors),
      hops: parseList(item?.hops),
      tags: parseList(item?.tags),
      ...(module.id === "wines" ? {
        sweetness: migrateWineSweetnessValue(defaults.sweetness, String(defaults.type ?? ""), String(defaults.style ?? "")),
        body: wineBodyValue(defaults.body)
      } : {}),
      ...(module.id === "packaged_beer" ? {
        vessel: normalizeBeerVessel(defaults.vessel),
        count: packagedCount(defaults.count ?? 1)
      } : {}),
      ...(module.id === "spirits" ? {
        fill_level: nearestFillStop(defaults.fill_level ?? 100),
        stock_count: defaults.stock_count == null || String(defaults.stock_count).trim() === "" ? 1 : spiritStock(defaults.stock_count)
      } : {})
    };
  });
  const [tagDraft,setTagDraft] = useState("");
  const [flavorDraft,setFlavorDraft] = useState("");
  const [hopDraft,setHopDraft] = useState("");
  const [error,setError] = useState("");
  const [suggestLock,setSuggestLock] = useState(() => String(item?.[module.primary] ?? ""));
  const existing = Boolean(item?.id);
  // Drafts are keyed per module and per record so a tap edit never restores into a spirit.
  const draftScope = `${module.id}:${item?.id ?? "new"}`;
  const { recovered, discard, dismiss, commit } = useFormDraft(draftScope, form, !review);
  const flavors = parseList(form.flavors);
  const hops = parseList(form.hops);
  const tags = parseList(form.tags);
  function restoreDraft() {
    if (recovered) setForm(recovered);
    dismiss();
  }
  async function submit(e:React.FormEvent) {
    e.preventDefault();
    const payload: Record<string, unknown> = {
      ...form,
      flavors: serializeList(flavors),
      hops: serializeList(hopDraft.trim() ? [...hops, hopDraft.trim()] : hops),
      tags: serializeList(parseTagInput([...tags, tagDraft].join(" ")))
    };
    for (const key of Object.keys(payload)) {
      if (key.startsWith("vote_") || key === "id" || key === "created_at" || key === "updated_at") {
        delete payload[key];
      }
    }
    if (module.id === "brews") {
      payload.status = normalizeBrewStatus(payload.status);
      for (const key of ["target_og", "target_fg", "measured_og", "measured_fg"] as const) {
        payload[key] = parseGravity(payload[key]);
      }
      const abv = brewAbv(payload);
      if (abv != null) payload.calculated_abv = abv;
    }
    if (module.id === "packaged_beer") {
      payload.count = packagedCount(payload.count);
      payload.vessel = normalizeBeerVessel(payload.vessel);
    }
    if (module.id === "spirits") {
      payload.fill_level = nearestFillStop(payload.fill_level);
      payload.stock_count = spiritStock(payload.stock_count ?? 1);
    }
    if (module.id === "wines") {
      payload.body = wineBodyValue(payload.body);
    }
    try {
      await api(`/inventory/${module.id}${existing ? `/${item!.id}` : ""}`,{method:existing?"PUT":"POST",body:JSON.stringify(payload)});
      commit();
      saved();
    } catch(err) {
      setError(err instanceof Error?err.message:"Could not save");
    }
  }
  function typeOptions(field: Field) {
    if (field.key === "sub_category" && module.id === "spirits") {
      return SPIRIT_TYPES[String(form.category || "Whiskey")] ?? [];
    }
    if (field.key === "style" && module.id === "wines") {
      return [...SPARKLING_STYLES];
    }
    return field.options ?? [];
  }
  function setWineFamily(type: string) {
    const style = type === "Sparkling" ? String(form.style ?? "") : "";
    setForm({ ...form, type, style, sweetness: defaultSweetnessForWine(type, style) });
  }
  function setWineStyle(style: string) {
    setForm({ ...form, style, sweetness: defaultSweetnessForWine(String(form.type ?? "Sparkling"), style) });
  }
  function setKegSize(liters: number) {
    const prev = Number(form.keg_size_l || 0);
    const remaining = Number(form.remaining_l ?? prev);
    const wasFull = prev <= 0 || Math.abs(remaining - prev) < 0.05;
    setForm({
      ...form,
      keg_size_l: liters,
      remaining_l: wasFull ? liters : Math.min(remaining, liters)
    });
  }
  function setGravityField(key: string, raw: string, commit = false) {
    setForm((current) => {
      const parsed = parseGravity(raw);
      const stored = commit ? (raw.trim() === "" ? "" : parsed ?? raw) : raw;
      const next = { ...current, [key]: stored };
      const abv = brewAbv({ ...next, [key]: parsed ?? stored });
      return abv != null ? { ...next, calculated_abv: abv } : next;
    });
  }
  return <div className={`modal-backdrop ${review?"review-backdrop":""}`}><form className="modal form-modal" onSubmit={submit}><header className="modal-header"><div><span className="eyebrow">{review?"FROM THE CAMERA":existing?"EDIT":"NEW"} {module.singular.toUpperCase()}</span><h2>{module.id === "taps" ? `Tap ${form.tap_number ?? ""}` : existing ? String(item![module.primary]) : review ? "Check this bottle" : `Add ${module.singular}`}</h2>{review && source && source !== "not_found" ? <span className="chip static source-chip">{LOOKUP_SOURCE_LABELS[source] ?? source}</span> : null}</div><button type="button" className="icon-button" aria-label="Close modal" onClick={close}><X/></button></header>
    {recovered && <div className="draft-restore">
      <div><strong>Unsaved draft found</strong><span>You left this form part-way through. Restore what you had typed?</span></div>
      <div className="draft-restore-actions">
        <button type="button" className="secondary" onClick={discard}>Start fresh</button>
        <button type="button" className="primary" onClick={restoreDraft}>Restore draft</button>
      </div>
    </div>}
    <div className="form-grid">{(module.id === "spirits" || module.id === "wines") && <label className="full toggle-field">
      <input type="checkbox" checked={Number(form.blocked_from_ordering ?? 0) === 1} onChange={(e) => setForm({ ...form, blocked_from_ordering: e.target.checked ? 1 : 0 })}/>
      <span><strong>Not for bar patrons</strong><small>Hides this bottle from the cocktail shelf and substitute suggestions, and flags it with an amber ribbon.</small></span>
    </label>}
    {module.fields.map((field) => {
      if (field.type === "image") {
        return <div className="full field-block" key={field.key}><span>{field.label}</span>
          <ImageField value={String(form.image_url ?? "")} onChange={(url) => setForm({ ...form, image_url: url })}/>
        </div>;
      }
      if (field.type === "flavors") {
        const catalog = module.id === "brews" ? BREW_FLAVOR_OPTIONS : FLAVOR_OPTIONS;
        const options = Array.from(new Set([...catalog, ...flavors]));
        return <label className="full" key={field.key}><span>{field.label}</span>
          <div className="chip-row">{options.map((value) => {
            const on = flavors.some((entry) => entry.toLowerCase() === value.toLowerCase());
            return <button type="button" key={value} className={on ? "chip active" : "chip"} onClick={() => setForm({ ...form, flavors: on ? flavors.filter((entry) => entry.toLowerCase() !== value.toLowerCase()) : [...flavors, value] })}>{value}</button>;
          })}</div>
          <div className="tag-input-row">
            <input value={flavorDraft} onChange={(e)=>setFlavorDraft(e.target.value)} placeholder={module.id === "brews" ? "Add grapefruit, pine, biscuit…" : "Add a custom flavor"}/>
            <button type="button" className="secondary" disabled={!flavorDraft.trim()} onClick={() => { setForm({ ...form, flavors: [...flavors, flavorDraft.trim()] }); setFlavorDraft(""); }}>Add</button>
          </div>
          {module.id === "brews" ? <small className="field-hint">Tap common notes or type your own. Several are fine.</small> : null}
        </label>;
      }
      if (field.type === "hops") {
        const options = Array.from(new Set([...HOP_OPTIONS, ...hops]));
        return <label className="full" key={field.key}><span>{field.label}</span>
          <div className="chip-row">{options.map((value) => {
            const on = hops.some((entry) => entry.toLowerCase() === value.toLowerCase());
            return <button type="button" key={value} className={on ? "chip active" : "chip"} onClick={() => setForm({ ...form, hops: on ? hops.filter((entry) => entry.toLowerCase() !== value.toLowerCase()) : [...hops, value] })}>{value}</button>;
          })}</div>
          <div className="tag-input-row">
            <input value={hopDraft} onChange={(e)=>setHopDraft(e.target.value)} placeholder="Add a hop name" onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); const next = hopDraft.trim(); if (!next) return; setForm({ ...form, hops: hops.some((entry) => entry.toLowerCase() === next.toLowerCase()) ? hops : [...hops, next] }); setHopDraft(""); } }}/>
            <button type="button" className="secondary" disabled={!hopDraft.trim()} onClick={() => { const next = hopDraft.trim(); setForm({ ...form, hops: hops.some((entry) => entry.toLowerCase() === next.toLowerCase()) ? hops : [...hops, next] }); setHopDraft(""); }}>Add</button>
          </div>
          <small className="field-hint">Tap every hop in the bill, or type a name {keeperName} uses that is not listed.</small>
        </label>;
      }
      if (field.type === "tags") {
        return <label className="full" key={field.key}><span>{field.label}</span>
          <div className="chip-row">{tags.map((value) => <button type="button" className="chip active" key={value} onClick={() => setForm({ ...form, tags: tags.filter((entry) => entry !== value) })}>#{value} ×</button>)}</div>
          <div className="tag-input-row">
            <input value={tagDraft} onChange={(e)=>setTagDraft(e.target.value)} placeholder="#irish #summer #rare" onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); setForm({ ...form, tags: parseTagInput([...tags, tagDraft].join(" ")) }); setTagDraft(""); } }}/>
            <button type="button" className="secondary" disabled={!tagDraft.trim()} onClick={() => { setForm({ ...form, tags: parseTagInput([...tags, tagDraft].join(" ")) }); setTagDraft(""); }}>Add tags</button>
          </div>
        </label>;
      }
      if (field.type === "tasting") {
        return <label className="full" key={field.key}><span>{field.label}</span><textarea value={String(form[field.key]??"")} onChange={(e)=>setForm({...form,[field.key]:e.target.value})} placeholder="Peat, orange oil, a long dry finish…"/></label>;
      }
      if (field.type === "wineSweetness") {
        return <div className="full field-block" key={field.key}><span>{field.label}</span>
          <WineSweetnessScale
            type={String(form.type ?? "Red")}
            style={String(form.style ?? "")}
            value={migrateWineSweetnessValue(form.sweetness, String(form.type ?? ""), String(form.style ?? ""))}
            onChange={(sweetness) => setForm({ ...form, sweetness })}
          />
        </div>;
      }
      if (field.type === "wineBody") {
        return <div className="full field-block" key={field.key}><span>{field.label}</span>
          <WineBodyScale value={form.body} onChange={(body) => setForm({ ...form, body })}/>
        </div>;
      }
      if (field.type === "brewStatus") {
        return <div className="full field-block" key={field.key}><span>{field.label}</span>
          <BrewStatusScale value={normalizeBrewStatus(form.status)} onChange={(status) => setForm({ ...form, status })}/>
        </div>;
      }
      if (field.type === "gravity") {
        return <label key={field.key}><span>{field.label}</span>
          <input
            inputMode="decimal"
            placeholder="1.054"
            value={form[field.key] == null ? "" : String(form[field.key])}
            onChange={(e) => setGravityField(field.key, e.target.value)}
            onBlur={(e) => setGravityField(field.key, e.target.value, true)}
          />
        </label>;
      }
      if (field.type === "brewAbv") {
        const computed = brewAbv(form);
        const display = computed != null ? formatAbv(computed) || "0" : String(form.calculated_abv ?? "");
        return <label key={field.key}><span>{field.label}</span>
          {computed != null
            ? <input readOnly value={display} aria-label="Calculated ABV"/>
            : <input type="number" step="0.1" value={display} onChange={(e) => setForm({ ...form, calculated_abv: e.target.value === "" ? "" : Number(e.target.value) })}/>}
          <small className="field-hint">{computed != null ? "From measured gravity, or target if you have not measured yet. (OG − FG) × 131.25" : "Enter gravity to calculate, or type ABV yourself."}</small>
        </label>;
      }
      if (field.type === "tapNumber") {
        return <label key={field.key}><span>{field.label}</span>
          <select value={String(form.tap_number ?? 1)} disabled={existing} onChange={(e) => setForm({ ...form, tap_number: Number(e.target.value) })}>
            {Array.from({ length: TAP_COUNT }, (_, index) => index + 1).map((n) => <option key={n} value={n}>{n}</option>)}
          </select>
        </label>;
      }
      if (field.type === "kegSize") {
        const current = Number(form.keg_size_l || DEFAULT_KEG_L);
        const options = KEG_SIZES.some((size) => Math.abs(size.liters - current) < 0.05)
          ? KEG_SIZES
          : [...KEG_SIZES, { label: `${current} L`, liters: current }];
        return <label key={field.key}><span>{field.label}</span>
          <select value={String(current)} onChange={(e) => setKegSize(Number(e.target.value))}>
            {options.map((size) => <option key={size.liters} value={size.liters}>{size.label} · {size.liters} L</option>)}
          </select>
        </label>;
      }
      if (field.type === "kegRemaining") {
        const size = Number(form.keg_size_l || DEFAULT_KEG_L);
        const remaining = Number(form.remaining_l ?? size);
        const active = nearestKegStop(remaining, size);
        const pints = pintsRemaining(remaining);
        return <div className="full field-block" key={field.key}><span>{field.label}</span>
          <div className="chip-row">
            {KEG_REMAINING_STOPS.map((stop) => (
              <button type="button" key={stop.percent} className={stop.percent === active ? "chip active" : "chip"} onClick={() => setForm({ ...form, remaining_l: remainingFromPercent(size, stop.percent) })}>{stop.label}</button>
            ))}
          </div>
          <small className="field-hint">{remaining <= 0 ? "Kicked" : `${pints} pint${pints === 1 ? "" : "s"} left`}</small>
        </div>;
      }
      if (field.type === "packagedCount") {
        const n = packagedCount(form.count);
        return <div className="full field-block" key={field.key}><span>{field.label}</span>
          <div className="count-stepper">
            <button type="button" className="icon-button" aria-label="Remove one" onClick={() => setForm({ ...form, count: Math.max(0, n - 1) })}>−</button>
            <strong>{n}</strong>
            <button type="button" className="icon-button" aria-label="Add one" onClick={() => setForm({ ...form, count: n + 1 })}>+</button>
          </div>
          <div className="chip-row">
            {PACK_COUNT_STOPS.map((stop) => (
              <button type="button" key={stop.count} className={stop.count === n ? "chip active" : "chip"} onClick={() => setForm({ ...form, count: stop.count })}>{stop.label}</button>
            ))}
          </div>
          <small className="field-hint">{packagedStockLabel(n, form.vessel)}</small>
        </div>;
      }
      if (field.type === "fillLevel") {
        return <div className="full field-block" key={field.key}><span>{field.label}</span>
          <FillLevelScale value={form.fill_level} onChange={(fill) => setForm({ ...form, fill_level: fill })}/>
        </div>;
      }
      if (field.type === "spiritStock") {
        const n = spiritStock(form.stock_count);
        return <div className="full field-block" key={field.key}><span>{field.label}</span>
          <div className="count-stepper">
            <button type="button" className="icon-button" aria-label="Remove one bottle" onClick={() => setForm({ ...form, stock_count: Math.max(0, n - 1) })}>−</button>
            <strong>{n}</strong>
            <button type="button" className="icon-button" aria-label="Add one bottle" onClick={() => setForm({ ...form, stock_count: n + 1 })}>+</button>
          </div>
          <small className="field-hint">{spiritStockLabel(n)}</small>
        </div>;
      }
      if (module.id === "wines" && field.key === "style" && String(form.type) !== "Sparkling" && !String(form.style ?? "").trim()) {
        return null;
      }
      const current = String(form[field.key] ?? "");
      const options = typeOptions(field);
      const optionList = options.length ? Array.from(new Set([...options, ...(current && !options.includes(current) ? [current] : [])])) : undefined;
      const optionalSelect = field.key === "sub_category" || field.key === "base_ingredient" || field.key === "style";
      const percentSelect = field.type === "percent";
      const nameSuggest = field.key === module.primary && !optionList && field.type !== "textarea" && field.type !== "number" && field.type !== "percent";
      if (nameSuggest) {
        return <div className="full field-block" key={field.key}><span>{field.label}</span>
          {module.id === "taps" && <div className="chip-row">
            <button type="button" className={isTapEmpty(form) ? "chip active" : "chip"} onClick={() => {
              setSuggestLock("");
              setForm((currentForm) => ({
                ...currentForm,
                ...emptyTapBeerFields(),
                tap_number: currentForm.tap_number,
                keg_size_l: currentForm.keg_size_l,
                flavors: [],
                tags: []
              }));
            }}>None</button>
          </div>}
          <div className="suggest-wrap">
            <input
              autoComplete="off"
              autoCorrect="off"
              spellCheck={false}
              value={current}
              placeholder={module.id === "taps" ? "None — or start typing a beer…" : existing ? undefined : "Start typing a name…"}
              onChange={(e) => setForm({ ...form, [field.key]: e.target.value })}
              onKeyDown={(e) => { if (e.key === "Escape") setSuggestLock(current); }}
            />
            <BottleSuggest
              moduleId={module.id}
              query={current}
              locked={suggestLock}
              allowCustomAdd
              onCustomAdd={(name) => setSuggestLock(name)}
              onPick={async (hit) => {
                try {
                  const values = await resolveSuggestion(module, hit);
                  setSuggestLock(String(values[module.primary] ?? current));
                  setForm((currentForm) => ({
                    ...currentForm,
                    ...values,
                    upc: String(currentForm.upc ?? "").trim() || values.upc,
                    tap_number: currentForm.tap_number,
                    keg_size_l: currentForm.keg_size_l ?? values.keg_size_l,
                    remaining_l: values.remaining_l ?? currentForm.keg_size_l ?? DEFAULT_KEG_L,
                    flavors: module.id === "taps" ? parseList(values.flavors ?? currentForm.flavors) : currentForm.flavors,
                    hops: module.id === "brews" ? (existing ? currentForm.hops : parseList(values.hops ?? currentForm.hops)) : currentForm.hops,
                    tags: module.id === "taps" ? parseList(values.tags ?? currentForm.tags) : currentForm.tags,
                    status: module.id === "brews" && existing ? currentForm.status : (values.status ?? currentForm.status)
                  }));
                } catch (err) {
                  setError(err instanceof Error ? err.message : "Could not load bottle details");
                }
              }}
            />
          </div>
          {!existing ? <small className="field-hint">{module.id === "brews" ? "Matches from packaged beer and COLA fill the rest of the form." : "Matches from your vault and COLA fill the rest of the form."}</small> : null}
          {module.id === "taps" ? <small className="field-hint">None leaves this handle empty. Find a house brew or packaged beer to put it on.</small> : null}
        </div>;
      }
      return <label className={field.type==="textarea"?"full":""} key={field.key}><span>{field.label}</span>
      {optionList ? <select value={current} onChange={(e)=>{
        const next = percentSelect ? Number(e.target.value) : e.target.value;
        if (module.id === "wines" && field.key === "type") { setWineFamily(String(next)); return; }
        if (module.id === "wines" && field.key === "style") { setWineStyle(String(next)); return; }
        setForm({...form,[field.key]:next});
      }}>{optionalSelect && <option value="">Select…</option>}{optionList.map((v)=><option key={v} value={v}>{percentSelect ? (v === "100" ? "Full (100%)" : v === "0" ? "Empty (0%)" : `${v}%`) : v}</option>)}</select> :
      field.type==="textarea" ? <textarea value={String(form[field.key]??"")} onChange={(e)=>setForm({...form,[field.key]:e.target.value})}/> :
      field.type?.startsWith("range") ? <div className="range-wrap"><input type="range" min={field.type==="range5"?1:0} max={field.type==="range5"?5:100} value={Number(form[field.key]??(field.type==="range5"?3:100))} onChange={(e)=>setForm({...form,[field.key]:Number(e.target.value)})}/><b>{String(form[field.key]??(field.type==="range5"?3:100))}</b></div> :
      <input type={field.type??"text"} step={field.type==="number"?"any":undefined} value={String(form[field.key]??"")} onChange={(e)=>setForm({...form,[field.key]:field.type==="number"?Number(e.target.value):e.target.value})}/>}</label>;
    })}</div>
    {error && <p className="error">{error}</p>}<footer className="modal-footer"><button type="button" className="secondary" onClick={close}>Cancel</button><button className="primary">Save to vault</button></footer></form></div>;
}

type IngredientLine = {
  text: string;
  state: "have" | "pantry" | "substitute" | "missing";
  using?: string;
  substitute_options?: SubstituteOption[];
};
type CocktailDrink = Item & {
  ingredients: string[];
  lines?: IngredientLine[];
  missing: string[];
  readiness: string;
  has_substitutes?: boolean;
  season: string;
  garnish: string;
  method: string;
  glassware: string;
  collection: string;
  notes?: string;
  image_url?: string;
  source_url?: string;
  bartender_fav?: number;
  expires_at?: string | null;
};
type ImportedRecipe = {
  name: string;
  ingredients: string[];
  method: string;
  glassware: string;
  garnish: string;
  season: string;
  notes: string;
  image_url: string;
  source_url: string;
};

function readinessLabel(readiness: string, guest = false) {
  if (readiness === "ready") return guest ? "OFF THE MENU" : "READY TO POUR";
  if (readiness === "almost") return guest ? "ONE BOTTLE AWAY" : "ONE ITEM AWAY";
  return guest ? "NOT TONIGHT" : "BUILD THE SHELF";
}

function cocktailLines(drink: CocktailDrink): IngredientLine[] {
  if (drink.lines?.length) return drink.lines;
  return (drink.ingredients ?? []).map((text) => ({
    text,
    state: drink.missing?.includes(text) ? "missing" : "have"
  }));
}

function substituteGroups(lines: IngredientLine[]): SubstituteGroup[] {
  return lines
    .filter((line) => Boolean(line.substitute_options?.length))
    .map((line) => ({ ingredient: line.text, options: line.substitute_options ?? [] }));
}


function FindDrinkWithBottleModal({ module, item, admin, onClose }:{
  module: Module; item: Item; admin: boolean; onClose: () => void;
}) {
  const bottleLabel = String(item[module.primary] ?? item.name ?? "this bottle");
  const kind = shelfKindForModule(module.id);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [matches, setMatches] = useState<CocktailDrink[]>([]);
  const [generated, setGenerated] = useState<GeneratedRecipe>();
  const [selected, setSelected] = useState<CocktailDrink>();
  const [source, setSource] = useState<"book" | "ai" | "none">("none");

  useEffect(() => {
    let cancelled = false;
    async function run() {
      if (!kind) {
        setLoading(false);
        setError("Couldn't find a drink for this bottle yet.");
        return;
      }
      setLoading(true);
      setError("");
      setMatches([]);
      setGenerated(undefined);
      setSource("none");
      try {
        const drinks = await api<CocktailDrink[]>("/cocktails/match");
        if (cancelled) return;
        const found = findRecipesForBottle(item as Record<string, unknown>, kind, drinks as Array<Record<string, unknown>>) as unknown as CocktailDrink[];
        const safeFound = found.map((drink) => guestSafeRecipe(drink as Record<string, unknown>) as CocktailDrink);
        if (safeFound.length) {
          setMatches(safeFound);
          setSource("book");
          setLoading(false);
          return;
        }
        const required_bottle = {
          name: String(item.name ?? item[module.primary] ?? ""),
          brand: String(item.brand ?? item.producer ?? item.maker ?? ""),
          category: String(item.category ?? ""),
          sub_category: String(item.sub_category ?? ""),
          type: String(item.type ?? ""),
          style: String(item.style ?? ""),
          kind
        };
        const prompt = `Create one cocktail recipe using ${bottleLabel} as a required ingredient.`;
        const data = await api<{ recipe: GeneratedRecipe }>("/ai/mixologist", {
          method: "POST",
          body: JSON.stringify({ prompt, required_bottle })
        });
        if (cancelled) return;
        setGenerated(guestSafeRecipe(data.recipe as unknown as Record<string, unknown>) as unknown as GeneratedRecipe);
        setSource("ai");
      } catch {
        if (!cancelled) {
          setError("Couldn't find a drink for this bottle yet.");
          setSource("none");
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    void run();
    return () => { cancelled = true; };
  }, [module, item, kind, bottleLabel]);

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label={`Drinks with ${bottleLabel}`}>
      <section className="modal recipe-modal find-drink-modal">
        <header className="modal-header">
          <div>
            <span className="eyebrow">FIND A DRINK</span>
            <h2>Drinks with {bottleLabel}</h2>
            <p>{source === "book" ? "From the house recipe book." : source === "ai" ? "Crafted by the mixologist for this bottle." : "Searching the shelf and recipe book…"}</p>
          </div>
          <button className="icon-button" onClick={onClose} aria-label="Close"><X/></button>
        </header>
        {loading && <div className="ai-loading" aria-live="polite"><LoaderCircle className="spinner"/><div><strong>Looking for a drink…</strong><span>Checking saved recipes, then the mixologist if needed.</span></div></div>}
        {!loading && error && <div className="ai-error"><CircleAlert/><div><strong>No luck yet</strong><span>{error}</span></div></div>}
        {!loading && !error && source === "book" && (
          <div className="find-drink-results">
            {matches.map((drink) => {
              const lines = cocktailLines(drink);
              return (
                <button type="button" className="recipe-card find-drink-card" key={String(drink.id ?? drink.name)} onClick={() => setSelected(drink)}>
                  <span className={`status ${drink.readiness}`}>{readinessLabel(drink.readiness, !admin)}</span>
                  <h3>{drink.name}</h3>
                  <p>{drink.method} · {drink.glassware}</p>
                  <ul className="ingredient-preview">
                    {lines.slice(0, 4).map((line) => (
                      <li key={line.text} className={`${line.state}${String((drink as { matched_ingredient?: string }).matched_ingredient) === line.text ? " matched-bottle" : ""}`}>
                        {line.text}
                        {String((drink as { matched_ingredient?: string }).matched_ingredient) === line.text ? <small> · this bottle</small> : null}
                      </li>
                    ))}
                  </ul>
                </button>
              );
            })}
          </div>
        )}
        {!loading && !error && source === "ai" && generated && (
          <article className="generated-recipe find-drink-generated">
            <div className="generated-heading">
              <div>
                <span className="eyebrow">MIXOLOGIST · {generated.season.toUpperCase()}</span>
                <h3>{generated.name}</h3>
                <p>{generated.notes}</p>
              </div>
              <GlassWater size={28}/>
            </div>
            <div className="recipe-modal-body">
              <div>
                <span className="eyebrow">INGREDIENTS</span>
                <ul className="ingredient-list">
                  {(() => {
                    const bottle = kind ? shelfBottleFromItem(item as Record<string, unknown>, kind) : null;
                    const matchedIndex = bottle
                      ? generated.ingredients.findIndex((line) => recipeIngredientMatchesBottle(line, bottle))
                      : -1;
                    return generated.ingredients.map((line, index) => {
                      const isMatch = index === matchedIndex;
                      return (
                        <li key={`${index}-${line}`} className={isMatch ? "have matched-bottle" : "have"}>
                          <span className="mark" aria-hidden="true">●</span>
                          <span>
                            {line}
                            {isMatch ? <small> · this bottle</small> : null}
                          </span>
                        </li>
                      );
                    });
                  })()}
                </ul>
              </div>
              <div className="recipe-details">
                <div><span>METHOD</span><strong>{generated.method}</strong></div>
                <div><span>GLASS</span><strong>{generated.glassware}</strong></div>
                <div><span>GARNISH</span><strong>{generated.garnish || "None"}</strong></div>
              </div>
            </div>
            {admin ? <p className="field-hint">Ask the Mixologist on What Can I Make? if you want to save this to Custom Cocktails.</p> : null}
          </article>
        )}
        <footer className="modal-footer">
          <button className="primary" onClick={onClose}>Close</button>
        </footer>
      </section>
      {selected && <RecipeModal
        drink={selected}
        admin={admin}
        close={() => setSelected(undefined)}
        onChanged={() => {}}
        onDeleted={() => setSelected(undefined)}
      />}
    </div>
  );
}

function Cocktails({ admin, sharedUrl, onSharedConsumed, focusMixologist = false, onMixologistFocused }: {
  admin: boolean;
  sharedUrl?: string;
  onSharedConsumed?: () => void;
  focusMixologist?: boolean;
  onMixologistFocused?: () => void;
}) {
  const { keeperName } = useHouse();
  const [drinks, setDrinks] = useState<CocktailDrink[]>([]);
  const [filter, setFilter] = useState("ready");
  const [season, setSeason] = useState("All");
  const [collection, setCollection] = useState("All");
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<CocktailDrink>();
  const [favoriteBusy, setFavoriteBusy] = useState<number>();
  const [importer, setImporter] = useState(Boolean(sharedUrl));
  const [loadError, setLoadError] = useState("");
  const mixologistSectionRef = useRef<HTMLElement | null>(null);
  const mixologistPromptRef = useRef<HTMLTextAreaElement | null>(null);
  const nowSeason = currentSeason();

  function scrollToMixologist() {
    const section = mixologistSectionRef.current;
    if (!section) return;
    const reduce = typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    section.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
    window.setTimeout(() => mixologistPromptRef.current?.focus({ preventScroll: true }), reduce ? 0 : 280);
  }

  useEffect(() => {
    if (!focusMixologist) return;
    const timer = window.setTimeout(() => {
      scrollToMixologist();
      onMixologistFocused?.();
    }, 80);
    return () => window.clearTimeout(timer);
  }, [focusMixologist, onMixologistFocused]);
  function load() {
    api<CocktailDrink[]>("/cocktails/match")
      .then((rows) => setDrinks([...rows].sort(compareCocktails)))
      .catch((err) => setLoadError(err instanceof Error ? err.message : "Could not load cocktail matches."));
  }
  useEffect(() => { load(); }, []);
  useEffect(() => {
    if (sharedUrl) setImporter(true);
  }, [sharedUrl]);
  function closeImporter() {
    setImporter(false);
    onSharedConsumed?.();
  }
  const queried = drinks.filter((drink) => {
    if (season !== "All" && drink.season !== season) return false;
    if (collection !== "All" && collectionGroup(drink.collection) !== collection) return false;
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return [drink.name, drink.method, drink.glassware, drink.collection, ...(drink.ingredients ?? [])]
      .join(" ").toLowerCase().includes(q);
  });
  const shown = queried.filter((drink) => filter === "all" || drink.readiness === filter);
  const ready = queried.filter((drink) => drink.readiness === "ready");
  const almost = queried.filter((drink) => drink.readiness === "almost");
  const favorites = drinks.filter((drink) => Number(drink.bartender_fav) > 0);
  function surprise() {
    if (!ready.length) return;
    setSelected(ready[Math.floor(Math.random() * ready.length)]);
  }
  async function toggleFavorite(drink: CocktailDrink) {
    if (!admin || favoriteBusy !== undefined) return;
    setFavoriteBusy(drink.id);
    setLoadError("");
    try {
      const next = await api<CocktailDrink>(`/cocktails/${drink.id}`, {
        method: "PUT",
        body: JSON.stringify({ bartender_fav: Number(drink.bartender_fav) <= 0 })
      });
      setDrinks((rows) => rows.map((row) => row.id === drink.id ? { ...row, bartender_fav: next.bartender_fav } : row).sort(compareCocktails));
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : "Could not update favorite.");
    } finally {
      setFavoriteBusy(undefined);
    }
  }
  return <>
    <PageTitle
      eyebrow="THE RECIPE INDEX"
      title={destinationTitle("cocktails", "What can I make?")}
      subtitle={admin
        ? `${ready.length} ready to pour · ${almost.length} one bottle away. Paste a recipe link, star ${keeperName}’s favorites, or pick a drink to show at the bar.`
        : `${ready.length} off the menu · ${almost.length} one bottle away. Pick a drink, then walk it over to ${keeperName}.`}
    />
    {loadError && <div className="ai-error load-error"><CircleAlert/><div><strong>Could not load recipes</strong><span>{loadError}</span></div></div>}
    <div className="cocktail-toolbar">
      <div className="segmented cocktail-filters">
        {([["ready", admin ? "Ready now" : "Off the menu"], ["almost", "Missing one"], ["all", "All recipes"]] as const).map(([id, label]) => (
          <button
            key={id}
            className={filter === id ? "active" : ""}
            onClick={() => setFilter(id)}
            title={id === "almost" ? MISSING_ONE_HINT : undefined}
            aria-label={id === "almost" ? `${label} — ${MISSING_ONE_HINT}` : undefined}
          >{label}</button>
        ))}
      </div>
      <div className="toolbar-actions">
        {admin && <button className="secondary" onClick={() => setImporter(true)}><Link size={17}/> Add from a link</button>}
        <button type="button" className="secondary" onClick={scrollToMixologist}><Sparkles size={17}/> Ask the Mixologist</button>
        <button className="primary surprise-button" disabled={!ready.length} onClick={surprise}><Shuffle size={18}/> Surprise me</button>
      </div>
    </div>
    {filter === "almost" && <p className="cocktail-filter-hint" aria-live="polite">{MISSING_ONE_HINT}</p>}
    <label className="search cocktail-search"><Search/><input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Negroni, mezcal, coupe…"/></label>
    {favorites.length > 0 && <section className="favorite-board">
      <div className="section-heading"><div><span className="eyebrow">BEHIND THE STICK</span><h2>Bartender favorites</h2></div></div>
      <div className="favorite-row">
        {favorites.map((drink) => (
          <button type="button" className="favorite-card" key={drink.id} onClick={() => setSelected(drink)}>
            <div className="card-icon">{drink.image_url ? <img src={String(drink.image_url)} alt={drink.name}/> : <Star/>}</div>
            <div>
              <span className="eyebrow">{readinessLabel(drink.readiness, !admin)}</span>
              {temporaryCocktailLabel(drink.expires_at) ? <span className="cocktail-temp-tag">{temporaryCocktailLabel(drink.expires_at)}</span> : null}
              <strong>{drink.name}</strong>
              <small>{drink.method} · {drink.glassware}</small>
            </div>
          </button>
        ))}
      </div>
    </section>}
    <section className="season-section">
      <span className="eyebrow">SEASON</span>
      <div className="season-filters">
        {SEASONS.map((value) => (
          <button key={value} className={season === value ? "active" : ""} onClick={() => setSeason(value)}>
            {value === "All" ? "All seasons" : value === nowSeason ? `${value} · now` : value}
          </button>
        ))}
      </div>
    </section>
    <section className="season-section">
      <span className="eyebrow">COLLECTION</span>
      <div className="season-filters">
        {[["All", "All books"], ["Classics", "Classics"], ["Seasonal", "Seasonal"], ["Custom", "Custom"]].map(([id, label]) => (
          <button key={id} className={collection === id ? "active" : ""} onClick={() => setCollection(id)}>{label}</button>
        ))}
      </div>
    </section>
    {!shown.length ? <Empty icon={Wine} title="No matching cocktails" text={search.trim() ? "Nothing matches that search — or ask the Mixologist for something custom." : season === "All" ? "Stock a few more bottles and check back, or ask the Mixologist for something custom." : `No ${season.toLowerCase()} recipes match this filter — or ask the Mixologist for something custom.`} actions={<button type="button" className="secondary" onClick={scrollToMixologist}><Sparkles size={16}/> Ask the Mixologist</button>}/> :
      <div className="cocktail-card-grid">{shown.map((drink) => (
        <CocktailCard
          key={drink.id}
          drink={drink}
          admin={admin}
          onOpen={() => setSelected(drink)}
          onToggleFavorite={() => void toggleFavorite(drink)}
          favoriteBusy={favoriteBusy === drink.id}
        />
      ))}</div>}
    <div className="mixologist-divider" role="separator" aria-hidden="true" />
    <MixologistPanel admin={admin} sectionRef={mixologistSectionRef} promptRef={mixologistPromptRef} onSaved={load}/>
    {selected && <RecipeModal
      drink={selected}
      admin={admin}
      close={() => setSelected(undefined)}
      onChanged={() => { load(); }}
      onDeleted={() => { setSelected(undefined); load(); }}
    />}
    {importer && admin && <RecipeImportModal admin={admin} initialUrl={sharedUrl} close={closeImporter} saved={() => { closeImporter(); load(); }}/>}
  </>;
}

function RecipeModal({ drink, admin, close, onChanged, onDeleted }:{
  drink: CocktailDrink; admin: boolean; close: () => void; onChanged: () => void; onDeleted: () => void;
}) {
  const [error, setError] = useState("");
  const [removing, setRemoving] = useState(false);
  const [fav, setFav] = useState(Number(drink.bartender_fav) > 0);
  const [substitutesOpen, setSubstitutesOpen] = useState(false);
  const [imageUrl, setImageUrl] = useState(String(drink.image_url ?? ""));
  const [findingPhoto, setFindingPhoto] = useState(false);
  const [photoNotice, setPhotoNotice] = useState("");
  const [photoDiagnostics, setPhotoDiagnostics] = useState<CocktailImageDiscoveryDiagnosticsView | null>(null);
  const lines = cocktailLines(drink);
  const groups = substituteGroups(lines);
  const custom = drink.collection === "Custom Cocktails";
  const temporary = temporaryCocktailLabel(drink.expires_at);
  const showFindPhoto = canFindCocktailPhoto(admin, imageUrl);

  useEffect(() => {
    setImageUrl(String(drink.image_url ?? ""));
    setPhotoNotice("");
  }, [drink.id, drink.image_url]);

  async function remove() {
    if (!custom || !admin || !confirm("Remove this custom recipe?")) return;
    setRemoving(true);
    setError("");
    try {
      await api(`/cocktails/${drink.id}`, { method: "DELETE" });
      onDeleted();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not remove recipe");
      setRemoving(false);
    }
  }
  async function toggleFav() {
    if (!admin) return;
    try {
      const next = await api<CocktailDrink>(`/cocktails/${drink.id}`, {
        method: "PUT",
        body: JSON.stringify({ bartender_fav: !fav })
      });
      setFav(Number(next.bartender_fav) > 0);
      onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update favorite");
    }
  }
    async function findPhoto() {
    if (!showFindPhoto || findingPhoto) return;
    setFindingPhoto(true);
    setPhotoNotice("");
    setPhotoDiagnostics(null);
    setError("");
    try {
      const result = await api<{
        status: "updated" | "no_result" | "already_has_image";
        image_url?: string;
        reason?: string;
        diagnostics?: CocktailImageDiscoveryDiagnosticsView;
      }>(`/cocktails/${drink.id}/find-image`, { method: "POST", body: "{}" });
      if (result.status === "updated" && result.image_url) {
        setImageUrl(result.image_url);
        setPhotoNotice(cocktailImageDiscoveryMessage("updated"));
        setPhotoDiagnostics(null);
        onChanged();
      } else if (result.status === "already_has_image") {
        if (result.image_url) setImageUrl(result.image_url);
        setPhotoNotice(cocktailImageDiscoveryMessage("already_has_image"));
        setPhotoDiagnostics(null);
        onChanged();
      } else {
        setPhotoNotice(cocktailImageDiscoveryMessage("no_result", result.reason));
        setPhotoDiagnostics(admin ? (result.diagnostics ?? null) : null);
      }
    } catch (err) {
      setPhotoNotice(cocktailImageDiscoveryMessage("error"));
      setPhotoDiagnostics(null);
      setError(err instanceof Error ? err.message : "Could not search for a photo");
    } finally {
      setFindingPhoto(false);
    }
  }
  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label={`${drink.name} recipe`}>
      <section className="modal recipe-modal">
        <header className="modal-header">
          <div>
            <span className="eyebrow">{drink.collection}{drink.season !== "All" ? ` · ${drink.season}` : ""}{fav ? " · FAVORITE" : ""}</span>
            {temporary ? <span className="cocktail-temp-tag">{temporary}</span> : null}
            <h2>{drink.name}</h2>
            <p>{[cocktailMethodSummary(drink.method), drink.glassware].filter(Boolean).join(" · ")}</p>
          </div>
          <button className="icon-button" onClick={close} aria-label="Close recipe"><X/></button>
        </header>
        <CocktailPhoto key={drink.id} id={drink.id} name={String(drink.name ?? "Cocktail")} imageUrl={imageUrl} admin={admin} onSaved={url => { setImageUrl(url); setPhotoNotice("Photo saved."); setPhotoDiagnostics(null); onChanged(); }}/>
        <div className="recipe-modal-body">
          <div>
            <span className="eyebrow">INGREDIENTS</span>
            <ul className="ingredient-list">
              {lines.map((line) => (
                <li key={line.text} className={line.state}>
                  <span className="mark" aria-hidden="true">{line.state === "missing" ? "✕" : line.state === "substitute" ? "↔" : "✓"}</span>
                  <span>
                    {line.text}
                    {line.state === "substitute" && line.using ? <small> using {line.using}</small> : null}
                    {line.state === "have" && line.using ? <small> · {line.using}</small> : null}
                    {line.state === "pantry" ? <small> · pantry</small> : null}
                    {line.state === "missing" ? <small>Restock needed</small> : null}
                  </span>
                </li>
              ))}
            </ul>
            {groups.length > 0 && <button type="button" className="secondary substitutes-trigger" onClick={() => setSubstitutesOpen(true)}>
              <Library size={16}/> View Substitutes
            </button>}
          </div>
          <div className="recipe-details">
            <CocktailRecipeInstructions method={drink.method} ingredients={drink.ingredients} glassware={drink.glassware} garnish={drink.garnish}/>
            <div><span>GLASS</span><strong>{drink.glassware}</strong></div>
            <div><span>GARNISH</span><strong>{drink.garnish || "None"}</strong></div>
            {drink.source_url ? <div><span>SOURCE</span><a href={String(drink.source_url)} target="_blank" rel="noreferrer">{String(drink.source_url).replace(/^https?:\/\//, "")}</a></div> : null}
          </div>
        </div>
        {drink.notes ? <article className="bottle-notes"><span className="eyebrow">NOTES</span><p>{drink.notes}</p></article> : null}
        {drink.missing.length > 0 && <p className="recipe-warning">Missing from the shelf: {drink.missing.join(", ")}</p>}
        {photoNotice ? <p className="field-hint" aria-live="polite">{photoNotice}</p> : null}
        {admin && photoDiagnostics && cocktailImageDiscoveryDiagnosticLines(photoDiagnostics).length > 0 ? (
          <details className="field-hint cocktail-photo-diagnostics">
            <summary>Photo search details</summary>
            <ul>
              {cocktailImageDiscoveryDiagnosticLines(photoDiagnostics).map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          </details>
        ) : null}
        {error ? <p className="error">{error}</p> : null}
        <footer className="modal-footer">
          {showFindPhoto && (
            <button type="button" className="secondary" disabled={findingPhoto} onClick={() => void findPhoto()}>
              {findingPhoto ? <><LoaderCircle className="spinner" size={16}/> Searching…</> : <><Camera size={16}/> Find photo</>}
            </button>
          )}
          {admin && <button type="button" className={fav ? "primary" : "secondary"} onClick={toggleFav}><Star size={16}/> {fav ? "Bartender favorite" : "Mark favorite"}</button>}
          {admin && custom && <button type="button" className="secondary danger" disabled={removing} onClick={remove}><Trash2 size={16}/> Remove</button>}
          <button className="primary" onClick={close}>Cheers</button>
        </footer>
      </section>
      {substitutesOpen && <SubstitutesDrawer groups={groups} close={() => setSubstitutesOpen(false)}/>}
    </div>
  );
}

function RecipeImportModal({ admin, close, saved, initialUrl }:{
  admin: boolean; close: () => void; saved: () => void; initialUrl?: string;
}) {
  const [url, setUrl] = useState(initialUrl ?? "");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [recipe, setRecipe] = useState<ImportedRecipe>();
  const [source, setSource] = useState("");
  const [favorite, setFavorite] = useState(false);
  const autoRead = useRef(Boolean(initialUrl));
  async function parse(raw = url) {
    const link = raw.trim();
    if (!link) return;
    setLoading(true);
    setError("");
    setRecipe(undefined);
    try {
      const data = await api<{ recipe: ImportedRecipe; source: string }>("/cocktails/import", {
        method: "POST",
        body: JSON.stringify({ url: link })
      });
      setRecipe(data.recipe);
      setSource(data.source);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not read that link");
    } finally {
      setLoading(false);
    }
  }
  useEffect(() => {
    if (!autoRead.current || !initialUrl) return;
    autoRead.current = false;
    void parse(initialUrl);
  }, [initialUrl]);
  async function useCopiedLink() {
    setError("");
    try {
      const text = await navigator.clipboard.readText();
      const found = extractSharedRecipeUrl({ text, url: text });
      if (!found) {
        setError("No recipe link on the clipboard. Paste one in the box.");
        return;
      }
      setUrl(found);
      await parse(found);
    } catch {
      setError("Paste the link in the box — this browser will not read the clipboard.");
    }
  }
  function takePastedLink(event: ClipboardEvent<HTMLInputElement>) {
    const text = event.clipboardData.getData("text");
    const found = extractSharedRecipeUrl({ text, url: text });
    if (!found) return;
    event.preventDefault();
    setUrl(found);
  }
  async function saveBook() {
    if (!recipe || !admin) return;
    setError("");
    try {
      await api("/cocktails/custom", {
        method: "POST",
        body: JSON.stringify({ ...recipe, bartender_fav: favorite })
      });
      saved();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save recipe");
    }
  }
  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true">
      <section className="modal recipe-modal">
        <header className="modal-header">
          <div>
            <span className="eyebrow">ADD FROM A LINK</span>
            <h2>Import a recipe</h2>
            <p>Paste a URL from Punch, Liquor.com, a blog, or anywhere that publishes a recipe. On Android you can also Share to The Smokey Barrel Bar &amp; Brewing. The vault reads the page and grabs a photo when it can.</p>
          </div>
          <button type="button" className="icon-button" aria-label="Close import recipe" onClick={close}><X/></button>
        </header>
        <label className="search finder-search"><Link/><input value={url} onChange={(e) => setUrl(e.target.value)} onPaste={takePastedLink} placeholder="https://…/paper-plane" autoFocus/></label>
        <div className="import-actions">
          <button type="button" className="secondary" disabled={loading} onClick={() => void useCopiedLink()}><ClipboardPaste size={16}/> Use copied link</button>
          <button type="button" className="primary" disabled={loading || !url.trim()} onClick={() => void parse()}>{loading ? "Reading the page…" : "Read recipe"}</button>
        </div>
        {recipe && <div className="import-preview">
          {recipe.image_url ? <img src={recipe.image_url} alt={recipe.name}/> : null}
          <div>
            <span className="eyebrow">{source === "ai" ? "READ WITH AI" : "FROM THE PAGE"}</span>
            <h3>{recipe.name}</h3>
            <p>{recipe.method}</p>
            <ul>{recipe.ingredients.map((line) => <li key={line}>{line}</li>)}</ul>
          </div>
        </div>}
        {recipe && admin && <label className="fav-check"><input type="checkbox" checked={favorite} onChange={(e) => setFavorite(e.target.checked)}/> Save as a bartender favorite</label>}
        {error ? <p className="error">{error}</p> : null}
        <footer className="modal-footer">
          <button type="button" className="secondary" onClick={close}>Close</button>
          {recipe && admin && <button type="button" className="primary" onClick={saveBook}><Save size={16}/> Save to Custom Cocktails</button>}
          {recipe && !admin && <small>Switch to Keeper Mode to save this to the recipe book.</small>}
        </footer>
      </section>
    </div>
  );
}

type GeneratedRecipe = { name:string; ingredients:string[]; method:string; glassware:string; garnish:string; season:string; notes:string };

function MixologistPanel({ sectionRef, promptRef, onSaved }: {
  admin: boolean;
  sectionRef?: RefObject<HTMLElement | null>;
  promptRef?: RefObject<HTMLTextAreaElement | null>;
  onSaved?: () => void;
}) {
  const [view, setView] = useState(emptyMixologistView);
  const [waitMs, setWaitMs] = useState(0);
  const busy = useRef(false);
  const recipe = view.recipe;
  const loading = view.loading;
  const error = view.error;
  const saved = view.saved;

  useEffect(() => {
    if (!loading) {
      setWaitMs(0);
      return;
    }
    setWaitMs(0);
    const started = Date.now();
    const tick = window.setInterval(() => setWaitMs(Date.now() - started), MIXOLOGIST_LOADING_STEP_MS);
    return () => window.clearInterval(tick);
  }, [loading]);

  async function run(request: string, previous?: MixologistRecipe, refinement?: string) {
    if (busy.current || view.saving) return;
    const change = refinement?.trim();
    if (refinement !== undefined && (!change || !previous)) return;
    busy.current = true;
    const asked = view.askedPrompt;
    setView((current) => reduceMixologist(current, change ? { type: "refine-start" } : previous ? { type: "retry-start" } : { type: "generate-start" }));
    let timedOut = false;
    const abort = new AbortController();
    const timeout = window.setTimeout(() => {
      timedOut = true;
      abort.abort();
    }, AI_MIXOLOGIST_TIMEOUT_MS);
    try {
      const data = await api<{recipe:GeneratedRecipe}>("/ai/mixologist", {
        method:"POST",
        body: JSON.stringify(change && previous ? mixologistRefineBody(asked, previous, change) : previous ? mixologistRetryBody(request, previous) : mixologistGenerateBody(request)),
        signal: abort.signal
      });
      setView((current) => reduceMixologist(current, { type: "success", recipe: data.recipe, prompt: change ? asked : request }));
    } catch (e) {
      setView((current) => reduceMixologist(current, { type: "failure", error: mixologistFailureMessage(e, timedOut) }));
    } finally {
      clearTimeout(timeout);
      busy.current = false;
      setView((current) => reduceMixologist(current, { type: "idle" }));
    }
  }
  async function save() {
    if (busy.current || !recipe || saved || loading || view.saving) return;
    busy.current = true;
    setView((current) => reduceMixologist(current, { type: "save-start" }));
    try {
      const data = await api<{ temporary?: boolean }>("/cocktails/generated", {
        method: "POST",
        body: JSON.stringify({
          name: recipe.name,
          ingredients: recipe.ingredients,
          method: recipe.method,
          glassware: recipe.glassware,
          garnish: recipe.garnish,
          season: recipe.season,
          notes: recipe.notes
        })
      });
      setView((current) => reduceMixologist(current, { type: "save-success", saved: data.temporary ? "guest" : "keeper" }));
      onSaved?.();
    } catch (e) {
      setView((current) => reduceMixologist(current, {
        type: "save-failure",
        error: e instanceof Error ? e.message : "Could not save the recipe."
      }));
    } finally {
      busy.current = false;
    }
  }
  const locked = mixologistActionsLocked(view);
  const saveLabel = view.saving ? "Saving…" : saved === "guest" ? "Saved for 24 hours" : saved === "keeper" ? "Saved to cocktails" : "Save cocktail";
  const loadingCopy = mixologistLoadingStep(waitMs);
  return (
    <section className="mixologist-panel" ref={sectionRef} id="ask-the-mixologist" aria-labelledby="mixologist-heading">
      <div className="section-heading">
        <div>
          <span className="eyebrow">ASK THE MIXOLOGIST</span>
          <h2 id="mixologist-heading">Want something different?</h2>
          <p>Describe a mood or a bottle. The mixologist only sees what is actually on the shelf, plus pantry staples.</p>
        </div>
      </div>
    <div className="mixologist" aria-busy={loading}>
      <Sparkles size={44}/>
      <div className="prompt-chips">{["Smoky and contemplative","Bright summer highball","Use my amaro","A low-ABV nightcap","Something with what I already have"].map((p)=><button type="button" key={p} disabled={locked} onClick={() => setView((current) => reduceMixologist(current, { type: "edit", text: p }))}>{p}</button>)}</div>
      <textarea ref={promptRef} id="mixologist-prompt" aria-label="Describe what you are in the mood for" value={view.textarea} onChange={(e) => setView((current) => reduceMixologist(current, { type: "edit", text: e.target.value }))} placeholder="Tonight I want something spirit-forward, smoky, and not too sweet…" disabled={locked}/>
      <div className="mixologist-actions">
        <button className="primary" disabled={locked||!view.textarea} aria-busy={loading} onClick={() => void run(view.textarea)}>{loading?<LoaderCircle className="spinner"/>:<Sparkles/>} {loading?"Crafting your recipe…":"Create my cocktail"}</button>
      </div>
      {loading&&<div className="ai-loading" aria-live="polite" aria-busy="true"><LoaderCircle className="spinner"/><div><strong>{view.refining ? "Adjusting the drink…" : view.retrying ? "Trying another drink…" : loadingCopy.title}</strong><span>{loadingCopy.detail}</span></div></div>}
      {error&&<div className="ai-error"><CircleAlert/><div><strong>Could not complete that request</strong><span>{error}</span></div></div>}
      {recipe&&<article className="generated-recipe"><div className="generated-heading"><div><span className="eyebrow">CUSTOM CREATION · {recipe.season.toUpperCase()}</span><h2>{recipe.name}</h2><p>{recipe.notes}</p></div><Sparkles/></div><div className="recipe-modal-body"><div><span className="eyebrow">INGREDIENTS</span><ul>{recipe.ingredients.map((ingredient)=><li key={ingredient}>{ingredient}</li>)}</ul></div><div className="recipe-details"><div><span>METHOD</span><strong>{recipe.method}</strong></div><div><span>GLASS</span><strong>{recipe.glassware}</strong></div><div><span>GARNISH</span><strong>{recipe.garnish}</strong></div></div></div><div className="generated-actions"><button className="primary" onClick={() => void save()} disabled={locked || saved !== ""}><Save/> {saveLabel}</button><button type="button" className="secondary" onClick={() => void run(view.askedPrompt, recipe)} disabled={locked}>Try another</button></div><div className="mixologist-refine"><span className="eyebrow">Want to change it?</span><textarea aria-label="Ask the mixologist to adjust this drink" placeholder="Ask the mixologist to adjust this drink…" value={view.refinementText} disabled={locked} onChange={(e) => setView((current) => reduceMixologist(current, { type: "edit-refinement", text: e.target.value }))}/><div className="prompt-chips">{MIXOLOGIST_REFINEMENTS.map(([label, text]) => <button type="button" key={label} disabled={locked} onClick={() => setView((current) => reduceMixologist(current, { type: "edit-refinement", text }))}>{label}</button>)}</div><button type="button" className="secondary" disabled={locked || !view.refinementText.trim()} onClick={() => void run(view.askedPrompt, recipe, view.refinementText)}>Update drink</button></div></article>}
    </div>
    </section>
  );
}

function lastBackupLabel(iso?: string) {
  const stamp = Date.parse(iso ?? "");
  if (!stamp) return "No portable copy downloaded yet.";
  const days = Math.floor((Date.now() - stamp) / 86_400_000);
  if (days <= 0) return "You took a portable copy today.";
  if (days === 1) return "Last portable copy was yesterday.";
  return `Last portable copy was ${days} days ago.`;
}

function lastBrewfatherSyncLabel(iso?: string) {
  const stamp = Date.parse(iso ?? "");
  if (!stamp) return "Not synced yet.";
  const minutes = Math.max(0, Math.floor((Date.now() - stamp) / 60_000));
  if (minutes < 1) return "Last sync was just now.";
  if (minutes === 1) return "Last sync was a minute ago.";
  if (minutes < 60) return `Last sync was ${minutes} minutes ago.`;
  const hours = Math.floor(minutes / 60);
  if (hours === 1) return "Last sync was an hour ago.";
  if (hours < 24) return `Last sync was ${hours} hours ago.`;
  const days = Math.floor(hours / 24);
  if (days === 1) return "Last sync was yesterday.";
  return `Last sync was ${days} days ago.`;
}

function SettingsPage({theme,setTheme,onHouseChange,go}:{theme:ThemeName;setTheme:(v:ThemeName)=>void;onHouseChange:(next:Partial<HouseInfo>)=>void;go:(page:string)=>void}) {
  const [settings,setSettings] = useState<Record<string, string | boolean>>({});
  const [keeperDraft,setKeeperDraft] = useState(DEFAULT_KEEPER_NAME);
  const [homepageDraft,setHomepageDraft] = useState(DEFAULT_HOMEPAGE_MESSAGE);
  const { notice: message, setNotice: setMessage } = useTransientNotice();
  const [syncing,setSyncing]=useState(false);
  const [syncingTaplist,setSyncingTaplist]=useState(false);
  useEffect(()=>{
    api<Record<string, string | boolean>>("/settings").then((values) => {
      setSettings(values);
      setKeeperDraft(clipKeeperName(String(values.keeperName ?? "")));
      setHomepageDraft(sanitizeHomepageMessage(String(values.homepage_message ?? DEFAULT_HOMEPAGE_MESSAGE)));
    }).catch((err)=>setMessage(err instanceof Error?err.message:"Could not load settings"));
  },[]);
  async function saveKeeper() {
    const name = clipKeeperName(keeperDraft);
    try {
      await api("/settings", { method: "PUT", body: JSON.stringify({ keeperName: name }) });
      setKeeperDraft(name);
      onHouseChange({ keeperName: name });
      setMessage("House name saved");
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "Could not save the house name");
    }
  }
  async function saveRestock(partial: Partial<RestockThresholds>) {
    const current = parseRestockThresholds(settings);
    const next = {
      ...settings,
      restockPackagedBelow: String(partial.packagedBelow ?? current.packagedBelow),
      restockSpiritFill: String(partial.spiritFill ?? current.spiritFill),
      restockWineBelow: String(partial.wineBelow ?? current.wineBelow)
    };
    setSettings(next);
    try {
      await api("/settings", { method: "PUT", body: JSON.stringify(next) });
      setMessage("Restock rules saved");
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "Could not save restock rules");
    }
  }
  async function syncBrewfather() {
    setSyncing(true);
    try {
      const result = await api<{ skipped: boolean; inserted: number; updated: number; lastSync: string | null }>("/brews/sync", {
        method: "POST",
        body: JSON.stringify({ force: true })
      });
      setSettings((current) => ({ ...current, brewfatherLastSync: result.lastSync ?? current.brewfatherLastSync }));
      onHouseChange({ brewfatherConfigured: true });
      setMessage(result.skipped ? "Already synced recently." : `Brewfather sync added ${result.inserted} and updated ${result.updated}.`);
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "Could not sync Brewfather");
    } finally {
      setSyncing(false);
    }
  }
  async function syncTaplistIo() {
    setSyncingTaplist(true);
    try {
      const result = await api<{ skipped: boolean; inserted: number; updated: number; cleared: number; lastSync: string | null }>("/taps/sync", {
        method: "POST",
        body: JSON.stringify({ force: true })
      });
      setSettings((current) => ({ ...current, taplistIoLastSync: result.lastSync ?? current.taplistIoLastSync }));
      onHouseChange({ taplistIoConfigured: true });
      const total = result.inserted + result.updated;
      setMessage(result.skipped ? "Already synced recently." : `Taplist.io sync updated ${total} tap${total === 1 ? "" : "s"}${result.cleared ? ` and cleared ${result.cleared}` : ""}.`);
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "Could not sync Taplist.io");
    } finally {
      setSyncingTaplist(false);
    }
  }
  const download=()=>{
    downloadExport("db")
      .then(() => {
        setSettings((current) => ({ ...current, lastBackupDownload: new Date().toISOString() }));
        setMessage("Portable copy downloaded");
      })
      .catch(()=>setMessage("Export failed"));
  };
  const [restarting,setRestarting]=useState(false);
  function text(key: string) {
    return String(settings[key] ?? "");
  }
  async function saveSettings(partial: Record<string, string>) {
    setSettings((current) => ({ ...current, ...partial }));
    try {
      await api("/settings", { method: "PUT", body: JSON.stringify(partial) });
      // Tip Jar / homepage read house.settings from /api/house — keep Guest Tips in sync
      // when Keeper toggles guest bartender or edits Cash App without a full reload.
      onHouseChange({ settings: partial });
      setMessage("Saved");
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "Could not save that setting");
    }
  }
  const enabledTabs = parseEnabledTabs(text("enabled_tabs"));
  const tabOrder = parseTabOrder(text("tab_order"));
  async function moveTab(index: number, delta: number) {
    const target = index + delta;
    if (target < 0 || target >= tabOrder.length) return;
    const next = [...tabOrder];
    [next[index], next[target]] = [next[target], next[index]];
    const json = serializeTabOrder(next);
    await saveSettings({ tab_order: json });
    onHouseChange({ settings: { tab_order: json } });
  }
  async function toggleTab(tab: TabKey) {
    const next = { ...enabledTabs, [tab]: enabledTabs[tab] ? 0 : 1 } as EnabledTabs;
    const json = serializeEnabledTabs(next);
    setSettings((current) => ({ ...current, enabled_tabs: json }));
    await saveSettings({ enabled_tabs: json });
    onHouseChange({ enabledTabs: next });
  }
  async function restartContainer() {
    if (!confirm("Checkpoint the database and restart the container? The vault will be unavailable for a few seconds.")) return;
    setRestarting(true);
    try {
      await api("/system/restart", { method: "POST" });
      setMessage("Restarting. Reload the page in a few seconds.");
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "Could not restart the container");
      setRestarting(false);
    }
  }
  const restockRules = parseRestockThresholds(settings);
  const brewfatherOn = settings.brewfatherConfigured === true || settings.brewfatherConfigured === "true";
  const taplistIoOn = settings.taplistIoConfigured === true || settings.taplistIoConfigured === "true";
  const bartenderOn = text("guest_bartender_enabled") === "1";
  const homepageOn = text("homepage_message_enabled") !== "0";
  const homepagePreview = sanitizeHomepageMessage(homepageDraft).trimEnd() || DEFAULT_HOMEPAGE_MESSAGE;
  async function saveHomepageMessage() {
    const cleaned = sanitizeHomepageMessage(homepageDraft);
    try {
      await api("/settings", { method: "PUT", body: JSON.stringify({ homepage_message: cleaned }) });
      setHomepageDraft(cleaned);
      setSettings((current) => ({ ...current, homepage_message: cleaned }));
      onHouseChange({ settings: { homepage_message: cleaned } });
      setMessage("Homepage message saved");
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "Could not save the homepage message");
    }
  }
  async function setHomepageEnabled(enabled: boolean) {
    const value = enabled ? "1" : "0";
    try {
      await api("/settings", { method: "PUT", body: JSON.stringify({ homepage_message_enabled: value }) });
      setSettings((current) => ({ ...current, homepage_message_enabled: value }));
      onHouseChange({ settings: { homepage_message_enabled: value } });
      setMessage(enabled ? "Homepage message shown" : "Homepage message hidden");
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "Could not update homepage message");
    }
  }
  async function resetHomepageMessage() {
    setHomepageDraft(DEFAULT_HOMEPAGE_MESSAGE);
    try {
      await api("/settings", {
        method: "PUT",
        body: JSON.stringify({
          homepage_message: DEFAULT_HOMEPAGE_MESSAGE,
          homepage_message_enabled: "1"
        })
      });
      setSettings((current) => ({
        ...current,
        homepage_message: DEFAULT_HOMEPAGE_MESSAGE,
        homepage_message_enabled: "1"
      }));
      onHouseChange({
        settings: {
          homepage_message: DEFAULT_HOMEPAGE_MESSAGE,
          homepage_message_enabled: "1"
        }
      });
      setMessage("Homepage message reset to default");
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "Could not reset the homepage message");
    }
  }
  return <>
    <PageTitle
      eyebrow="THE KEEPER"
      title="The house keys."
      subtitle="House name, guest tabs, tip handles, PIN, restock cutoffs, Taplist.io, Brewfather, and a copy of the vault you can take with you."
    />
    <div className="settings-grid">
      <section className="settings-card">
        <span className="eyebrow">THE HOUSE</span>
        <h3>Keeper name</h3>
        <p>Used on Give us your 2 cents and guest copy instead of a hardcoded name.</p>
        <label><span>Name</span><input value={keeperDraft} maxLength={MAX_KEEPER_NAME} onChange={(e)=>setKeeperDraft(e.target.value)} placeholder={DEFAULT_KEEPER_NAME}/></label>
        <button type="button" className="primary" onClick={() => void saveKeeper()}>Save house name</button>
      </section>
      <section className="settings-card homepage-message-card">
        <span className="eyebrow">HOMEPAGE</span>
        <h3>Homepage message</h3>
        <p>Shown under the Smokey Barrel wordmark. Guests see the published line only — the time-of-day greeting stays separate.</p>
        <label className="toggle-field">
          <input type="checkbox" checked={homepageOn} onChange={(e)=>void setHomepageEnabled(e.target.checked)}/>
          <span><strong>Show on homepage</strong><small> Turning off hides the message without deleting it.</small></span>
        </label>
        <label>
          <span>Message</span>
          <textarea
            value={homepageDraft}
            maxLength={MAX_HOMEPAGE_MESSAGE}
            rows={4}
            onChange={(e)=>setHomepageDraft(sanitizeHomepageMessage(e.target.value))}
            placeholder={DEFAULT_HOMEPAGE_MESSAGE}
          />
        </label>
        <small className="field-hint homepage-message-count">{homepageDraft.length} / {MAX_HOMEPAGE_MESSAGE}</small>
        <div className="homepage-message-preview" aria-live="polite">
          <span className="eyebrow">PREVIEW</span>
          <p className="hero-message">{homepagePreview}</p>
        </div>
        <div className="settings-card-actions">
          <button type="button" className="primary" onClick={() => void saveHomepageMessage()}>Save message</button>
          <button type="button" className="secondary" onClick={() => void resetHomepageMessage()}>Reset to default</button>
        </div>
      </section>
      <section className="settings-card">
        <span className="eyebrow">UNLOCK</span>
        <h3>Master PIN</h3>
        <p>4–12 digits. Changing it does not lock you out of this session.</p>
        <PinChange onMessage={setMessage} onPinChanged={() => {
          api<HouseInfo>("/house").then((next) => onHouseChange(next)).catch(() => {});
        }}/>
      </section>
      <section className="settings-card">
        <span className="eyebrow">DISPLAY</span>
        <h3>Appearance</h3>
        <p>Choose Light or Dark. The same screens and guest availability gauges work in both. Guest Mode uses the same toggle in the top bar.</p>
        <div className="theme-grid">{THEME_NAMES.map((t)=>(
          <button type="button" key={t} className={theme===t?"active":""} onClick={()=>setTheme(t)}>
            <span className={`theme-swatch ${t}`}/>{themeLabel(t)}
          </button>
        ))}</div>
      </section>
      <section className="settings-card">
        <span className="eyebrow">STORE RUN</span>
        <h3>Restock list</h3>
        <p>Live snapshot of what is low right now — not a pour history. Tap a cutoff; it saves immediately. Bottles with a spare stay off the list so you can Open next instead of buying.</p>
        <label><span>Cans &amp; bottles — flag when below</span><div className="chip-row restock-stops">{RESTOCK_PACKAGED_STOPS.map((count) => <button type="button" key={count} className={`chip${restockRules.packagedBelow === count ? " active" : ""}`} onClick={() => void saveRestock({ packagedBelow: count })}>{count}</button>)}</div></label>
        <label><span>Spirits — flag at or below</span><div className="chip-row restock-stops">{FILL_STOPS.filter((stop) => stop.percent <= 75).map((stop) => <button type="button" key={stop.percent} className={`chip${restockRules.spiritFill === stop.percent ? " active" : ""}`} onClick={() => void saveRestock({ spiritFill: stop.percent })}>{stop.label}</button>)}</div></label>
        <label><span>Wine — flag when below</span><div className="chip-row restock-stops">{RESTOCK_WINE_STOPS.map((count) => <button type="button" key={count} className={`chip${restockRules.wineBelow === count ? " active" : ""}`} onClick={() => void saveRestock({ wineBelow: count })}>{count}</button>)}</div></label>
      </section>
      <section className="settings-card">
        <span className="eyebrow">BREWFATHER</span>
        <h3>Brewery sync</h3>
        <p>{brewfatherOn
          ? "Batches pull from Brewfather. The vault displays them; packaged beer and taps stay here."
          : "Add BREWFATHER_USER_ID and BREWFATHER_API_KEY on the host to pull batches. Keys never appear here."}</p>
        {brewfatherOn && <p>{lastBrewfatherSyncLabel(String(settings.brewfatherLastSync ?? ""))}</p>}
        <button type="button" className="secondary" disabled={!brewfatherOn || syncing} onClick={() => void syncBrewfather()}>
          <RefreshCw size={17}/> {syncing ? "Syncing…" : "Sync now"}
        </button>
      </section>
      <section className="settings-card">
        <span className="eyebrow">TAPLIST.IO</span>
        <h3>On Tap sync</h3>
        <p>{taplistIoOn
          ? "Active taps pull from Taplist.io. Brewery Lab stays on Brewfather, and Keeper notes stay here."
          : "Add TAPLIST_IO_VENUE and TAPLIST_IO_API_TOKEN on the host to pull active taps. Keys never appear here."}</p>
        {taplistIoOn && <p>{lastBrewfatherSyncLabel(String(settings.taplistIoLastSync ?? ""))}</p>}
        <button type="button" className="secondary" disabled={!taplistIoOn || syncingTaplist} onClick={() => void syncTaplistIo()}>
          <RefreshCw size={17}/> {syncingTaplist ? "Syncing…" : "Sync now"}
        </button>
      </section>
      <BulkImport onMessage={setMessage} onQueued={() => go("import")}/>
      <EnrichmentServicesHealth/>
      <EnrichmentMaintenance onMessage={setMessage}/>
      <InventoryRecountCard onMessage={setMessage} onStartScan={() => go("scan")}/>
      <InventoryCleanupPreview/>
      <section className="settings-card">
        <span className="eyebrow">GUEST PORTAL</span>
        <h3>Visible tabs</h3>
        <p>Switch a tab off and it disappears from every guest device. Keeper pages are never hidden.</p>
        <div className="chip-row">{TAB_KEYS.map((tab) => (
          <button type="button" key={tab} className={`chip${enabledTabs[tab] ? " active" : ""}`} onClick={() => void toggleTab(tab)}>{TAB_LABELS[tab]}</button>
        ))}</div>

        <h3 className="settings-subhead">Sidebar order</h3>
        <p>Arrange how the tabs stack in the sidebar. Patrons see the same order, minus anything switched off above.</p>
        <ol className="tab-order-list">{tabOrder.map((tab, index) => (
          <li className={`tab-order-row${enabledTabs[tab] ? "" : " tab-order-off"}`} key={tab}>
            <span className="tab-order-rank">{index + 1}</span>
            <span className="tab-order-name">{TAB_LABELS[tab]}</span>
            {!enabledTabs[tab] && <span className="tab-order-hidden">Hidden</span>}
            <div className="tab-order-actions">
              <button type="button" className="icon-button" aria-label={`Move ${TAB_LABELS[tab]} up`} disabled={index === 0} onClick={() => void moveTab(index, -1)}><ChevronUp size={17}/></button>
              <button type="button" className="icon-button" aria-label={`Move ${TAB_LABELS[tab]} down`} disabled={index === tabOrder.length - 1} onClick={() => void moveTab(index, 1)}><ChevronDown size={17}/></button>
            </div>
          </li>
        ))}</ol>
      </section>
      <section className="settings-card">
        <span className="eyebrow">THE DOOR</span>
        <h3>Location &amp; community</h3>
        <p>Shown in the guest footer. Keep the exact address out of it — guests message you for that.</p>
        <label><span>Location line</span><input value={text("bar_location_text")} onChange={(e)=>setSettings({...settings, bar_location_text: e.target.value})} onBlur={(e)=>void saveSettings({ bar_location_text: e.target.value })} placeholder="Located in 19605"/></label>
        <label><span>Private Facebook group URL</span><input value={text("facebook_group_url")} onChange={(e)=>setSettings({...settings, facebook_group_url: e.target.value})} onBlur={(e)=>void saveSettings({ facebook_group_url: e.target.value })} placeholder="https://facebook.com/groups/…"/></label>
        <label><span>Discord webhook for unanswered messages</span><input value={text("discord_webhook_url")} onChange={(e)=>setSettings({...settings, discord_webhook_url: e.target.value})} onBlur={(e)=>void saveSettings({ discord_webhook_url: e.target.value })} placeholder="https://discord.com/api/webhooks/…"/></label>
        <small className="field-hint">A DISCORD_WEBHOOK_URL environment variable overrides this value.</small>
      </section>
      <section className="settings-card">
        <span className="eyebrow">HOUSE TIP JAR</span>
        <h3>Tip handles</h3>
        <p>Guests get a tappable deep link plus an on-screen QR code for each handle you fill in.</p>
        <label><span>Blurb</span><textarea value={text("house_tip_blurb")} onChange={(e)=>setSettings({...settings, house_tip_blurb: e.target.value})} onBlur={(e)=>void saveSettings({ house_tip_blurb: e.target.value })}/></label>
        <label><span>Venmo</span><input value={text("tip_venmo")} onChange={(e)=>setSettings({...settings, tip_venmo: e.target.value})} onBlur={(e)=>void saveSettings({ tip_venmo: e.target.value })} placeholder="@Nick-Vault"/></label>
        <label><span>Cash App</span><input value={text("tip_cashapp")} onChange={(e)=>setSettings({...settings, tip_cashapp: e.target.value})} onBlur={(e)=>void saveSettings({ tip_cashapp: e.target.value })} placeholder="$smokybarrel"/></label>
        <label><span>PayPal</span><input value={text("tip_paypal")} onChange={(e)=>setSettings({...settings, tip_paypal: e.target.value})} onBlur={(e)=>void saveSettings({ tip_paypal: e.target.value })} placeholder="paypal.me handle"/></label>
      </section>
      <section className="settings-card">
        <span className="eyebrow">GUEST BARTENDER</span>
        <h3>Behind the stick tonight</h3>
        <p>Turn this on and a guest bartender card sits above the house tip jar, with an Apple Cash action and QR code.</p>
        <label className="toggle-field">
          <input type="checkbox" checked={bartenderOn} onChange={(e)=>void saveSettings({ guest_bartender_enabled: e.target.checked ? "1" : "0" })}/>
          <span><strong>Show the guest bartender card</strong></span>
        </label>
        {bartenderOn && <>
          <label><span>Name</span><input value={text("guest_bartender_name")} onChange={(e)=>setSettings({...settings, guest_bartender_name: e.target.value})} onBlur={(e)=>void saveSettings({ guest_bartender_name: e.target.value })}/></label>
          <label><span>Bio</span><textarea value={text("guest_bartender_bio")} onChange={(e)=>setSettings({...settings, guest_bartender_bio: e.target.value})} onBlur={(e)=>void saveSettings({ guest_bartender_bio: e.target.value })}/></label>
          <label><span>Photo URL</span><input value={text("guest_bartender_photo")} onChange={(e)=>setSettings({...settings, guest_bartender_photo: e.target.value})} onBlur={(e)=>void saveSettings({ guest_bartender_photo: e.target.value })}/></label>
          <label><span>Apple Cash phone number</span><input value={text("guest_bartender_applecash")} onChange={(e)=>setSettings({...settings, guest_bartender_applecash: e.target.value})} onBlur={(e)=>void saveSettings({ guest_bartender_applecash: e.target.value })} placeholder="(610) 555-0134"/></label>
          <label><span>Venmo</span><input value={text("guest_bartender_venmo")} onChange={(e)=>setSettings({...settings, guest_bartender_venmo: e.target.value})} onBlur={(e)=>void saveSettings({ guest_bartender_venmo: e.target.value })}/></label>
          <label><span>Cash App</span><input value={text("guest_bartender_cashapp")} onChange={(e)=>setSettings({...settings, guest_bartender_cashapp: e.target.value})} onBlur={(e)=>void saveSettings({ guest_bartender_cashapp: e.target.value })}/></label>
          <label><span>PayPal</span><input value={text("guest_bartender_paypal")} onChange={(e)=>setSettings({...settings, guest_bartender_paypal: e.target.value})} onBlur={(e)=>void saveSettings({ guest_bartender_paypal: e.target.value })}/></label>
        </>}
      </section>
      <section className="settings-card">
        <span className="eyebrow">PORTABLE COPY</span>
        <h3>Backup</h3>
        <p>Daily snapshots stay on this machine. Download a copy when you want one in the drawer. {lastBackupLabel(String(settings.lastBackupDownload ?? ""))}</p>
        <button type="button" className="secondary" onClick={download}><Database/> Download the vault</button>
      </section>
      <section className="settings-card">
        <span className="eyebrow">MAINTENANCE</span>
        <h3>Restart the container</h3>
        <p>Checkpoints the write-ahead log, then exits so your restart policy brings the vault back up. Nothing is lost.</p>
        <button type="button" className="secondary danger" disabled={restarting} onClick={() => void restartContainer()}>
          <Power size={17}/> {restarting ? "Restarting…" : "Safe restart"}
        </button>
      </section>
      <BuildInfoCard/>
    </div>
    {message&&<div className="toast">{message}</div>}
  </>;
}

type BuildInfoResponse = {
  build: string;
  date: string;
  dateLabel: string;
  subtitle: string;
  pr: number;
  sha: string | null;
};

/** Keeper-only deployment identifier so Nick can confirm the live build is current. */
function BuildInfoCard() {
  const [info, setInfo] = useState<BuildInfoResponse | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    api<BuildInfoResponse>("/admin/build")
      .then(setInfo)
      .catch((err) => setError(err instanceof Error ? err.message : "Could not load build info"));
  }, []);
  return (
    <section className="settings-card">
      <span className="eyebrow">DEPLOYMENT</span>
      <h3>Build</h3>
      <p>Confirm the live app includes the latest updates.</p>
      {info ? (
        <div className="build-info">
          <strong className="build-info-number">Build {info.build}</strong>
          <span>{info.subtitle}</span>
        </div>
      ) : error ? (
        <p className="field-hint">{error}</p>
      ) : (
        <p className="field-hint">Loading…</p>
      )}
    </section>
  );
}

const BULK_IMPORT_SAMPLE = `upc,name,kind
080686000891,Buffalo Trace,spirits
012345678905,,beer`;

type QueueOutcome = {
  queued: number;
  skipped: number;
  started: boolean;
  running: boolean;
};

function BulkImport({onMessage,onQueued}:{onMessage:(value:string)=>void;onQueued:()=>void}){
  const [text,setText]=useState("");
  const [busy,setBusy]=useState(false);
  const [outcome,setOutcome]=useState<QueueOutcome|null>(null);
  const [error,setError]=useState("");

  async function run(){
    setError("");
    setOutcome(null);
    const trimmed=text.trim();
    if(!trimmed) return;
    let body: Record<string, unknown> = { csv: trimmed };
    if (trimmed.startsWith("{") || trimmed.startsWith("[")) {
      try {
        const parsed: unknown = JSON.parse(trimmed);
        body = Array.isArray(parsed) ? { items: parsed } : parsed as Record<string, unknown>;
      } catch {
        setError("That JSON could not be read. Paste a CSV of UPCs, or a JSON array of items.");
        return;
      }
    }
    setBusy(true);
    try{
      const result=await api<QueueOutcome>("/inventory/import-batch",{method:"POST",body:JSON.stringify(body)});
      setOutcome(result);
      onMessage(`Queued ${result.queued} row${result.queued===1?"":"s"} for Import Review. Nothing is written until you commit Ready rows.`);
      if(result.queued) setText("");
      onQueued();
    }catch(err){
      setError(err instanceof Error?err.message:"Could not queue that import");
    }finally{
      setBusy(false);
    }
  }

  return <section className="settings-card">
    <span className="eyebrow">CATALOG</span>
    <h3>Overnight CSV / JSON queue</h3>
    <p>Paste a CSV of UPCs or a JSON array. List-only lookups fill Import Review overnight. Empty photos still count as Ready. Commit writes Ready rows only — misses stay in the queue.</p>
    <textarea className="bulk-import-input" rows={8} spellCheck={false} value={text} placeholder={BULK_IMPORT_SAMPLE} onChange={(e)=>setText(e.target.value)}/>
    <div className="bulk-import-actions">
      <button type="button" className="primary" disabled={busy||!text.trim()} onClick={() => void run()}>
        <Upload size={17}/> {busy?"Queuing…":"Queue for Import Review"}
      </button>
      <button type="button" className="secondary" disabled={busy} onClick={()=>{setText(BULK_IMPORT_SAMPLE);setOutcome(null);setError("");}}>Load example</button>
    </div>
    {error && <p className="error">{error}</p>}
    {outcome && <p className="bulk-import-banner">
      Queued {outcome.queued} row{outcome.queued===1?"":"s"}
      {outcome.skipped>0 ? ` · ${outcome.skipped} skipped` : ""}.
      Open Import Review to confirm Ready bottles.
    </p>}
  </section>;
}

function PinChange({onMessage,onPinChanged}:{onMessage:(value:string)=>void;onPinChanged?:()=>void}){
  const [currentPin,setCurrentPin]=useState("");
  const [newPin,setNewPin]=useState("");
  const [confirmPin,setConfirmPin]=useState("");
  const digitsOnly=(value:string)=>value.replace(/\D/g,"").slice(0,12);
  /** The new fields stay locked until the keeper proves they know the current PIN. */
  const verified=/^\d{4,12}$/.test(currentPin);
  const longEnough=/^\d{4,12}$/.test(newPin);
  const matches=longEnough&&newPin===confirmPin;
  const mismatch=Boolean(confirmPin)&&newPin!==confirmPin;
  async function change(){
    try{
      await api("/auth/pin",{method:"POST",body:JSON.stringify({currentPin,newPin})});
      setCurrentPin("");
      setNewPin("");
      setConfirmPin("");
      onMessage("Master PIN updated");
      onPinChanged?.();
    }catch(error){
      onMessage(error instanceof Error?error.message:"Could not update PIN");
    }
  }
  return <div className="stack settings-pin">
    <label><span>Current PIN</span><input type="password" inputMode="numeric" autoComplete="off" value={currentPin} onChange={(e)=>setCurrentPin(digitsOnly(e.target.value))}/></label>
    <label><span>New PIN</span><input type="password" inputMode="numeric" autoComplete="off" disabled={!verified} value={newPin} onChange={(e)=>setNewPin(digitsOnly(e.target.value))}/></label>
    <label><span>Confirm new PIN</span><input type="password" inputMode="numeric" autoComplete="off" disabled={!verified} value={confirmPin} onChange={(e)=>setConfirmPin(digitsOnly(e.target.value))}/></label>
    {!verified && <small>Enter the current PIN to unlock these fields.</small>}
    {mismatch && <p className="error">Those PINs do not match.</p>}
    <button type="button" className="primary" disabled={!verified||!matches} onClick={() => void change()}>Update master PIN</button>
    <small>Four digits keeps the PIN enterable on the unlock numpad.</small>
  </div>;
}

const PIN_LENGTH = 4;
const NUMPAD_DIGITS = ["1","2","3","4","5","6","7","8","9"];

/**
 * Touch-first PIN entry. There is deliberately no text input: an on-screen pad keeps the
 * iOS keyboard from covering the modal on a shared iPad, so a hardware keyboard is wired
 * up separately for desktop keepers.
 */
function Unlock({onClose,onSuccess}:{onClose:()=>void;onSuccess:()=>void}) {
  const { defaultPinHint } = useHouse();
  const [pin,setPin]=useState("");
  const [error,setError]=useState("");
  const [shake,setShake]=useState(false);
  const [busy,setBusy]=useState(false);
  const shakeTimer=useRef<number|undefined>(undefined);
  const busyRef=useRef(false);

  useEffect(()=>()=>{ if(shakeTimer.current) window.clearTimeout(shakeTimer.current); },[]);

  const reject=useCallback((message:string)=>{
    setError(message);
    setPin("");
    setShake(true);
    if(shakeTimer.current) window.clearTimeout(shakeTimer.current);
    shakeTimer.current=window.setTimeout(()=>setShake(false),450);
  },[]);

  const attempt=useCallback(async (candidate:string)=>{
    if(!candidate||busyRef.current) return;
    busyRef.current=true;
    setBusy(true);
    try{
      const data=await api<{token:string}>("/auth/unlock",{method:"POST",body:JSON.stringify({pin:candidate})});
      setToken(data.token);
      onSuccess();
    }catch(err){
      if(err instanceof ApiError&&err.status===401) reject("Incorrect PIN");
      else if(err instanceof ApiError&&err.status===429) reject(err.message);
      else if(err instanceof ApiError&&err.status===UNREACHABLE_STATUS) reject("Cannot reach the vault server — check that it is running.");
      else reject(err instanceof Error?`Unlock failed: ${err.message}`:"Unlock failed");
    }finally{
      busyRef.current=false;
      setBusy(false);
    }
  },[onSuccess,reject]);

  const press=useCallback((digit:string)=>{
    if(busyRef.current) return;
    setError("");
    setPin((current)=>{
      if(current.length>=PIN_LENGTH) return current;
      const next=current+digit;
      if(next.length===PIN_LENGTH) void attempt(next);
      return next;
    });
  },[attempt]);

  const backspace=useCallback(()=>{
    if(busyRef.current) return;
    setError("");
    setPin((current)=>current.slice(0,-1));
  },[]);

  useEffect(()=>{
    function onKey(event:KeyboardEvent){
      if(event.key>="0"&&event.key<="9"){ event.preventDefault(); press(event.key); }
      else if(event.key==="Backspace"){ event.preventDefault(); backspace(); }
      else if(event.key==="Escape"){ event.preventDefault(); onClose(); }
    }
    window.addEventListener("keydown",onKey);
    return ()=>window.removeEventListener("keydown",onKey);
  },[press,backspace,onClose]);

  return <div className="modal-backdrop"><div className="modal unlock-modal" role="dialog" aria-modal="true" aria-label="Enter Keeper PIN">
    <button type="button" className="icon-button close" onClick={onClose} aria-label="Close"><X/></button>
    <div className="lock-seal"><Lock/></div>
    <span className="eyebrow">KEEPER ACCESS</span>
    <h2>Enter Keeper PIN</h2>
    <p>Switch to Keeper Mode to manage the collection.</p>
    <div className={`pin-dots${shake?" shake":""}`} role="status" aria-label={`${pin.length} of ${PIN_LENGTH} digits entered`}>
      {Array.from({length:PIN_LENGTH},(_,index)=>(
        <span key={index} className={`pin-dot${index<pin.length?" filled":""}`}/>
      ))}
    </div>
    <p className={`pin-message${error?" error":""}`}>{error || (busy?"Checking…":"\u00a0")}</p>
    <div className="numpad-grid">
      {NUMPAD_DIGITS.map((digit)=>(
        <button type="button" key={digit} className="numpad-btn" disabled={busy} onClick={()=>press(digit)}>{digit}</button>
      ))}
      <button type="button" className="numpad-btn numpad-aux" disabled={busy||!pin} onClick={backspace} aria-label="Delete last digit"><ArrowLeft size={22}/></button>
      <button type="button" className="numpad-btn" disabled={busy} onClick={()=>press("0")}>0</button>
      <button type="button" className="numpad-btn numpad-enter" disabled={busy||!pin} onClick={()=>void attempt(pin)} aria-label="Unlock">
        {busy?<LoaderCircle size={22} className="spinner"/>:<LockOpen size={22}/>}
      </button>
    </div>
    <button type="button" className="secondary wide" onClick={onClose}>Cancel</button>
    {defaultPinHint && <small>First launch default: 1234</small>}
  </div></div>;
}

function uniqueValues(items: Item[], key: string) {
  return [...new Set(items.map((item) => String(item[key] ?? "").trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b));
}
function uniqueWineKinds(items: Item[]) {
  const values = new Set<string>();
  for (const item of items) {
    const type = String(item.type ?? "").trim();
    const style = String(item.style ?? "").trim();
    if (type) values.add(type);
    if (style) values.add(style);
  }
  return [...values].sort((a, b) => a.localeCompare(b));
}
function FillLevelScale({ value, onChange }:{
  value: unknown; onChange?: (percent: number) => void;
}) {
  const current = nearestFillStop(value);
  const index = Math.max(0, FILL_STOPS.findIndex((stop) => stop.percent === current));
  const pct = FILL_STOPS.length > 1 ? (index / (FILL_STOPS.length - 1)) * 100 : 0;
  const readOnly = !onChange;
  return (
    <div className={`wine-scale fill-scale${readOnly ? " read-only" : ""}`}>
      <div className="wine-scale-track" aria-hidden="true">
        <span className="wine-scale-marker" style={{ left: `${pct}%` }}/>
      </div>
      <div className="wine-scale-stops" role={readOnly ? "list" : "radiogroup"} aria-label="Fill">
        {FILL_STOPS.map((stop) => readOnly ? (
          <span role="listitem" key={stop.percent} className={stop.percent === current ? "wine-scale-stop active" : "wine-scale-stop"}>{stop.label}</span>
        ) : (
          <button type="button" key={stop.percent} className={stop.percent === current ? "wine-scale-stop active" : "wine-scale-stop"} aria-pressed={stop.percent === current} onClick={() => onChange(stop.percent)}>{stop.label}</button>
        ))}
      </div>
    </div>
  );
}
function WineBodyScale({ value, onChange }:{
  value: unknown; onChange?: (body: number) => void;
}) {
  const current = wineBodyValue(value);
  const index = Math.max(0, WINE_BODY_STOPS.findIndex((stop) => stop.value === current));
  const pct = WINE_BODY_STOPS.length > 1 ? (index / (WINE_BODY_STOPS.length - 1)) * 100 : 0;
  const readOnly = !onChange;
  return (
    <div className={`wine-scale fill-scale${readOnly ? " read-only" : ""}`}>
      <div className="wine-scale-track" aria-hidden="true">
        <span className="wine-scale-marker" style={{ left: `${pct}%` }}/>
      </div>
      <div className="wine-scale-stops" role={readOnly ? "list" : "radiogroup"} aria-label="Body">
        {WINE_BODY_STOPS.map((stop) => readOnly ? (
          <span role="listitem" key={stop.value} className={stop.value === current ? "wine-scale-stop active" : "wine-scale-stop"}>{stop.label}</span>
        ) : (
          <button type="button" key={stop.value} className={stop.value === current ? "wine-scale-stop active" : "wine-scale-stop"} aria-pressed={stop.value === current} onClick={() => onChange(stop.value)}>{stop.label}</button>
        ))}
      </div>
    </div>
  );
}
function WineSweetnessScale({ type, style, value, onChange }:{
  type: string; style: string; value: string; onChange?: (value: string) => void;
}) {
  const stops = wineSweetnessStops(type, style);
  const all = value && !stops.includes(value) ? [...stops, value] : stops;
  const index = Math.max(0, all.indexOf(value));
  const pct = all.length > 1 ? (index / (all.length - 1)) * 100 : 0;
  const readOnly = !onChange;
  return (
    <div className={`wine-scale${readOnly ? " read-only" : ""}`}>
      <div className="wine-scale-track" aria-hidden="true">
        {value ? <span className="wine-scale-marker" style={{ left: `${pct}%` }}/> : null}
      </div>
      <div className="wine-scale-stops" role={readOnly ? "list" : "radiogroup"} aria-label="Sweetness">
        {all.map((stop) => readOnly ? (
          <span role="listitem" key={stop} className={stop === value ? "wine-scale-stop active" : "wine-scale-stop"}>{stop}</span>
        ) : (
          <button type="button" key={stop} className={stop === value ? "wine-scale-stop active" : "wine-scale-stop"} aria-pressed={stop === value} onClick={() => onChange(stop)}>{stop}</button>
        ))}
      </div>
    </div>
  );
}
function BrewStatusScale({ value, onChange, abv, onTap }:{
  value: string; onChange?: (value: string) => void; abv?: string; onTap?: string;
}) {
  const current = normalizeBrewStatus(value);
  const index = Math.max(0, BREW_STATUSES.indexOf(current));
  const pct = BREW_STATUSES.length > 1 ? (index / (BREW_STATUSES.length - 1)) * 100 : 0;
  const readOnly = !onChange;
  const hint = [abv ? `${abv}% ABV` : "", onTap].filter(Boolean).join(" · ");
  return (
    <div className={`wine-scale brew-scale${readOnly ? " read-only" : ""}`}>
      <div className="wine-scale-track" aria-hidden="true">
        <span className="wine-scale-marker" style={{ left: `${pct}%` }}/>
      </div>
      <div className="wine-scale-stops" role={readOnly ? "list" : "radiogroup"} aria-label="Brew status">
        {BREW_STATUSES.map((stop) => readOnly ? (
          <span role="listitem" key={stop} className={stop === current ? "wine-scale-stop active" : "wine-scale-stop"}>{stop}</span>
        ) : (
          <button type="button" key={stop} className={stop === current ? "wine-scale-stop active" : "wine-scale-stop"} aria-pressed={stop === current} onClick={() => onChange(stop)}>{stop}</button>
        ))}
      </div>
      {hint ? <small className="field-hint">{hint}</small> : null}
    </div>
  );
}
function BrewPipeline({ status }:{ status: string }) {
  const current = normalizeBrewStatus(status);
  const index = BREW_STATUSES.indexOf(current);
  return (
    <div className="brew-pipeline" aria-hidden="true">
      {BREW_STATUSES.map((stop, stopIndex) => (
        <span key={stop} className={stopIndex < index ? "done" : stopIndex === index ? "current" : ""}/>
      ))}
    </div>
  );
}
function uniqueItemLists(items: Item[], key: string) {
  return [...new Set(items.flatMap((item) => parseList(item[key])))].sort((a, b) => a.localeCompare(b));
}
function PageTitle({eyebrow,title,subtitle}:{eyebrow:string;title:string;subtitle:string}){return <div className="page-title"><span className="eyebrow">{eyebrow}</span><h1>{title}</h1><p>{subtitle}</p></div>}
function Empty({icon:Icon,title,text,actions}:{icon:typeof Bottle;title:string;text:string;actions?:ReactNode}){return <div className="empty"><Icon/><h3>{title}</h3><p>{text}</p>{actions ? <div className="empty-actions">{actions}</div> : null}</div>}
