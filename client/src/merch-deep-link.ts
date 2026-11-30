/**
 * Stable guest-facing merch deep links for the state-based SPA.
 * Format: `?merch=<id>` — deterministic, bookmarkable, refresh-safe.
 */

export function parseMerchIdFromSearch(search: string): number | null {
  const raw = search.startsWith("?") ? search.slice(1) : search;
  const params = new URLSearchParams(raw);
  const value = params.get("merch");
  if (!value || !/^\d+$/.test(value)) return null;
  const id = Number(value);
  return Number.isFinite(id) && id > 0 ? id : null;
}

/** Absolute deep-link URL for sharing a specific merch item. */
export function buildMerchDeepLink(origin: string, pathname: string, merchId: number): string {
  const url = new URL(pathname || "/", origin);
  url.searchParams.set("merch", String(merchId));
  return url.href;
}

/** Merge or clear the `merch` search param while preserving unrelated query keys. */
export function withMerchSearchParam(search: string, merchId: number | null): string {
  const raw = search.startsWith("?") ? search.slice(1) : search;
  const params = new URLSearchParams(raw);
  if (merchId == null) params.delete("merch");
  else params.set("merch", String(merchId));
  const next = params.toString();
  return next ? `?${next}` : "";
}

export function syncMerchDeepLinkUrl(
  location: Pick<Location, "pathname" | "search">,
  history: Pick<History, "replaceState" | "pushState">,
  merchId: number | null,
  mode: "replace" | "push" = "replace"
): void {
  const nextSearch = withMerchSearchParam(location.search, merchId);
  if (nextSearch === (location.search || "")) return;
  const url = `${location.pathname || "/"}${nextSearch}`;
  if (mode === "push") history.pushState({}, "", url);
  else history.replaceState({}, "", url);
}
