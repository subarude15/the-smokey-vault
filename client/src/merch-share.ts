/**
 * Share / copy and photo helpers for merch items.
 * Prefer Web Share API; fall back to Clipboard; otherwise surface the URL.
 */

export type MerchSharePayload = {
  title: string;
  text: string;
  url: string;
};

export type MerchShareResult = "shared" | "copied" | "fallback" | "cancelled";

/** Return the ordered list of non-empty photo URLs (0, 1, or 2) for a merch item. */
export function merchPhotos(item: { image_url?: string | null; image_url_2?: string | null }): string[] {
  const out: string[] = [];
  for (const raw of [item.image_url, item.image_url_2]) {
    const trimmed = typeof raw === "string" ? raw.trim() : "";
    if (trimmed && !out.includes(trimmed)) out.push(trimmed);
  }
  return out;
}

export function buildMerchSharePayload(
  item: { name: string; suggested_donation?: string; description?: string },
  url: string
): MerchSharePayload {
  const title = String(item.name ?? "").trim() || "Merch";
  const price = String(item.suggested_donation ?? "").trim();
  const text = price ? `${title} — ${price}` : title;
  return { title, text, url };
}

export async function shareOrCopyMerchLink(
  payload: MerchSharePayload,
  apis: {
    canShare?: boolean;
    share?: (data: { title?: string; text?: string; url?: string }) => Promise<void>;
    clipboardWrite?: (text: string) => Promise<void>;
  } = {}
): Promise<MerchShareResult> {
  const canShare = apis.canShare
    ?? (typeof navigator !== "undefined" && typeof navigator.share === "function");
  const share = apis.share
    ?? (canShare && typeof navigator !== "undefined" ? navigator.share.bind(navigator) : undefined);
  const clipboardWrite = apis.clipboardWrite
    ?? (typeof navigator !== "undefined" && navigator.clipboard?.writeText
      ? navigator.clipboard.writeText.bind(navigator.clipboard)
      : undefined);

  if (share) {
    try {
      await share({ title: payload.title, text: payload.text, url: payload.url });
      return "shared";
    } catch (error) {
      if (error instanceof Error && error.name === "AbortError") return "cancelled";
      // Share failed — fall through to clipboard.
    }
  }

  if (clipboardWrite) {
    try {
      await clipboardWrite(payload.url);
      return "copied";
    } catch {
      // Clipboard failed — fall through to visible URL fallback.
    }
  }

  return "fallback";
}
