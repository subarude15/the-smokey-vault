import { useEffect, useMemo, useRef, useState } from "react";
import { CheckCircle2, CircleAlert, Minus, Plus, RotateCcw, ScanBarcode, XCircle } from "lucide-react";
import { api } from "./api";
import { type ImportKind } from "./catalog";
import { ScanSessionScanner } from "./ScanSessionScanner";
import { playScanFeedback } from "./scan-feedback";

export const SCAN_DUPLICATE_COOLDOWN_MS = 2500;
const SAME_PROMPT_BOUNCE_MS = 600;
const QUICK_ADD_QUANTITIES = [1, 2, 6, 12] as const;

type ScanSessionAction =
  | "added"
  | "updated"
  | "confirm_existing"
  | "needs_review"
  | "duplicate"
  | "failed";

type ScanSessionUndo = {
  table: "spirits" | "packaged_beer" | "wines";
  id: number;
  action: "added" | "updated";
  snapshot: Record<string, unknown>;
};

type ScanSessionSaveResult = {
  action: ScanSessionAction;
  upc: string;
  name: string;
  table: "spirits" | "packaged_beer" | "wines" | null;
  existingId?: number;
  moduleLabel: string;
  message: string;
  quantityField?: string;
  quantityBefore?: number;
  quantityAfter?: number;
  enrichmentQueued: boolean;
  undo?: ScanSessionUndo;
};

type PendingExistingPrompt = {
  upc: string;
  name: string;
  table: "spirits" | "packaged_beer" | "wines";
  id: number;
  moduleLabel: string;
  quantityBefore: number;
  addQuantity: number;
  promptedAt: number;
};

type RecentScan = {
  id: number;
  at: number;
  upc: string;
  name: string;
  action: ScanSessionAction;
  message: string;
};

type SessionStats = {
  total: number;
  added: number;
  updated: number;
  needsReview: number;
  failed: number;
};

function emptyStats(): SessionStats {
  return { total: 0, added: 0, updated: 0, needsReview: 0, failed: 0 };
}

function unitLabel(table: "spirits" | "packaged_beer" | "wines", quantity: number) {
  if (table === "packaged_beer") return quantity === 1 ? "beer" : "beers";
  return quantity === 1 ? "bottle" : "bottles";
}

function clampAddQuantity(value: number) {
  if (!Number.isFinite(value) || value < 1) return 1;
  return Math.min(99, Math.floor(value));
}

function resultLabel(action: ScanSessionAction) {
  if (action === "added") return "Added";
  if (action === "updated") return "Updated";
  if (action === "confirm_existing") return "Existing bottle";
  if (action === "needs_review") return "Needs review";
  if (action === "duplicate") return "Already scanned";
  return "Failed";
}

function resultIcon(action: ScanSessionAction) {
  if (action === "added" || action === "updated") return <CheckCircle2 size={16}/>;
  if (action === "needs_review" || action === "duplicate" || action === "confirm_existing") return <CircleAlert size={16}/>;
  return <XCircle size={16}/>;
}

function relativeTime(at: number) {
  const seconds = Math.max(0, Math.floor((Date.now() - at) / 1000));
  if (seconds < 5) return "just now";
  if (seconds < 60) return `${seconds}s ago`;
  const minutes = Math.floor(seconds / 60);
  return minutes === 1 ? "1 min ago" : `${minutes} min ago`;
}

export function ScanSession({
  onFinish,
  onReview,
  onViewBottle,
  paused = false,
  initialScan = null,
  onInitialScanConsumed
}: {
  onFinish: (summary: SessionStats & { startedAt: number }) => void;
  onReview?: () => void;
  onViewBottle?: (table: "spirits" | "packaged_beer" | "wines", id: number) => void;
  /** Pause the camera when the Scan tab is parked (session still active). */
  paused?: boolean;
  initialScan?: { code: string; scannedAt: number } | null;
  onInitialScanConsumed?: () => void;
}) {
  const [kind, setKind] = useState<ImportKind>("spirits");
  const [busy, setBusy] = useState(false);
  const [stats, setStats] = useState<SessionStats>(() => emptyStats());
  const [recent, setRecent] = useState<RecentScan[]>([]);
  const [lastResult, setLastResult] = useState<ScanSessionSaveResult | null>(null);
  const [lastUndo, setLastUndo] = useState<ScanSessionUndo | null>(null);
  const [pendingExisting, setPendingExisting] = useState<PendingExistingPrompt | null>(null);
  const pendingExistingRef = useRef<PendingExistingPrompt | null>(null);
  pendingExistingRef.current = pendingExisting;
  const [error, setError] = useState("");
  const startedAt = useRef(Date.now());
  const lastUpcRef = useRef<{ upc: string; at: number } | null>(null);
  const recentId = useRef(0);

  const elapsed = useMemo(() => {
    const minutes = Math.floor((Date.now() - startedAt.current) / 60_000);
    if (minutes < 1) return "under 1 min";
    return minutes === 1 ? "1 min" : `${minutes} min`;
  }, [stats.total, recent.length]);

  useEffect(() => {
    if (!initialScan || paused) return;
    const { code, scannedAt } = initialScan;
    onInitialScanConsumed?.();
    void handleUpc(code, scannedAt);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- consume handed-off scan once
  }, [initialScan, paused]);

  function pushRecent(entry: Omit<RecentScan, "id" | "at">) {
    recentId.current += 1;
    setRecent((current) => [{ id: recentId.current, at: Date.now(), ...entry }, ...current].slice(0, 10));
  }

  function applyStats(action: ScanSessionAction) {
    setStats((current) => ({
      total: current.total + (action === "duplicate" || action === "confirm_existing" ? 0 : 1),
      added: current.added + (action === "added" ? 1 : 0),
      updated: current.updated + (action === "updated" ? 1 : 0),
      needsReview: current.needsReview + (action === "needs_review" ? 1 : 0),
      failed: current.failed + (action === "failed" ? 1 : 0)
    }));
  }

  async function commitPendingExisting(prompt: PendingExistingPrompt): Promise<boolean> {
    const quantity = clampAddQuantity(prompt.addQuantity);
    setError("");
    setBusy(true);
    try {
      const result = await api<ScanSessionSaveResult>("/admin/inventory/scan-session/add-existing", {
        method: "POST",
        body: JSON.stringify({
          table: prompt.table,
          id: prompt.id,
          quantity,
          upc: prompt.upc
        })
      });
      if (result.action === "failed") {
        playScanFeedback("error");
        setError(result.message || "Could not update inventory");
        return false;
      }
      setPendingExisting(null);
      pendingExistingRef.current = null;
      setLastResult(result);
      setLastUndo(result.undo ?? null);
      applyStats(result.action);
      pushRecent({
        upc: result.upc,
        name: result.name,
        action: result.action,
        message: result.message
      });
      playScanFeedback("success");
      return true;
    } catch (err) {
      playScanFeedback("error");
      const message = err instanceof Error ? err.message : "Could not update inventory";
      setError(message);
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function finishSession() {
    const activePrompt = pendingExistingRef.current;
    if (activePrompt) {
      const ok = await commitPendingExisting(activePrompt);
      if (!ok) return;
      onFinish({
        ...stats,
        total: stats.total + 1,
        updated: stats.updated + 1,
        startedAt: startedAt.current
      });
      return;
    }
    onFinish({ ...stats, startedAt: startedAt.current });
  }

  function skipPendingExisting() {
    setPendingExisting(null);
    pendingExistingRef.current = null;
  }

  function adjustPendingQuantity(nextQuantity: number) {
    setPendingExisting((current) => {
      if (!current) return null;
      const updated = { ...current, addQuantity: clampAddQuantity(nextQuantity) };
      pendingExistingRef.current = updated;
      return updated;
    });
  }

  async function handleUpc(upc: string, scannedAt = Date.now()) {
    setError("");
    const now = scannedAt;
    const activePrompt = pendingExistingRef.current;

    if (activePrompt) {
      if (activePrompt.upc === upc) {
        if (now - activePrompt.promptedAt < SAME_PROMPT_BOUNCE_MS) {
          playScanFeedback("warn");
          return;
        }
        const bumped: PendingExistingPrompt = {
          ...activePrompt,
          addQuantity: clampAddQuantity(activePrompt.addQuantity + 1),
          promptedAt: now
        };
        pendingExistingRef.current = bumped;
        setPendingExisting(bumped);
        lastUpcRef.current = { upc, at: now };
        playScanFeedback("success");
        return;
      }
      // Scanning a different bottle auto-commits the pending add so rapid shelf scanning never stalls.
      // If saving the pending bottle fails, keep its prompt and error visible instead of dropping it.
      const committed = await commitPendingExisting(activePrompt);
      if (!committed) return;
    }

    const last = lastUpcRef.current;
    if (last && last.upc === upc && now - last.at < SCAN_DUPLICATE_COOLDOWN_MS) {
      playScanFeedback("warn");
      setLastResult({
        action: "duplicate",
        upc,
        name: lastResult?.upc === upc ? lastResult.name : upc,
        table: null,
        moduleLabel: "",
        message: "Already scanned — wait a moment before scanning the same bottle again.",
        enrichmentQueued: false
      });
      pushRecent({ upc, name: upc, action: "duplicate", message: "Already scanned" });
      return;
    }
    lastUpcRef.current = { upc, at: now };

    setBusy(true);
    try {
      const result = await api<ScanSessionSaveResult>("/admin/inventory/scan-session/save", {
        method: "POST",
        body: JSON.stringify({ code: upc, kind, promptExisting: true })
      });
      if (result.action === "confirm_existing" && result.table && result.existingId) {
        const prompt: PendingExistingPrompt = {
          upc: result.upc,
          name: result.name,
          table: result.table,
          id: result.existingId,
          moduleLabel: result.moduleLabel,
          quantityBefore: result.quantityBefore ?? 0,
          addQuantity: 1,
          promptedAt: now
        };
        pendingExistingRef.current = prompt;
        setPendingExisting(prompt);
        playScanFeedback("warn");
        return;
      }
      setLastResult(result);
      setLastUndo(result.undo ?? null);
      applyStats(result.action);
      pushRecent({
        upc: result.upc,
        name: result.name,
        action: result.action,
        message: result.message
      });
      if (result.action === "failed") playScanFeedback("error");
      else if (result.action === "needs_review") playScanFeedback("warn");
      else playScanFeedback("success");
    } catch (err) {
      playScanFeedback("error");
      const message = err instanceof Error ? err.message : "Scan save failed";
      setError(message);
      setLastResult({
        action: "failed",
        upc,
        name: upc,
        table: null,
        moduleLabel: "",
        message,
        enrichmentQueued: false
      });
      applyStats("failed");
      pushRecent({ upc, name: upc, action: "failed", message });
    } finally {
      setBusy(false);
    }
  }

  async function undoLast() {
    if (!lastUndo) return;
    setBusy(true);
    setError("");
    try {
      await api("/admin/inventory/scan-session/undo", {
        method: "POST",
        body: JSON.stringify(lastUndo)
      });
      setLastUndo(null);
      setStats((current) => ({
        ...current,
        total: Math.max(0, current.total - 1),
        added: lastUndo.action === "added" ? Math.max(0, current.added - 1) : current.added,
        updated: lastUndo.action === "updated" ? Math.max(0, current.updated - 1) : current.updated
      }));
      setLastResult(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not undo the last scan");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="scan-session">
      <div className="scan-session-header">
        <div>
          <span className="eyebrow">SHELF SCAN</span>
          <h2>Scan inventory</h2>
          <p>Scan → add to inventory → next bottle. Enrichment runs in the background.</p>
        </div>
        <div className="scan-session-meta">
          <span>{elapsed}</span>
          <button type="button" className="secondary" disabled={busy} onClick={() => void finishSession()}>
            Finish scanning
          </button>
        </div>
      </div>

      <div className="scan-session-grid">
        <div className="scan-session-main">
          <ScanSessionScanner
            kind={kind}
            onKindChange={setKind}
            onUpc={handleUpc}
            busy={busy}
            paused={paused}
            statusHint={busy ? "Saving…" : paused ? "Shelf scan paused — return to Scan to continue" : undefined}
          />
          {pendingExisting && (
            <form
              className="scan-session-confirm"
              aria-live="polite"
              onSubmit={(event) => {
                event.preventDefault();
                void commitPendingExisting(pendingExisting);
              }}
            >
              <div className="scan-session-result-head">
                <CircleAlert size={18}/>
                <strong>{pendingExisting.name}</strong>
              </div>
              <p className="scan-session-confirm-copy">
                Already in {pendingExisting.moduleLabel} (currently <strong>{pendingExisting.quantityBefore}</strong> in stock). Add{" "}
                <strong>{pendingExisting.addQuantity} {unitLabel(pendingExisting.table, pendingExisting.addQuantity)}</strong> to{" "}
                <strong>{pendingExisting.name}</strong>’s existing inventory?
              </p>
              <div className="scan-session-qty-row">
                <div className="scan-session-stepper" role="group" aria-label="Quantity to add">
                  <button
                    type="button"
                    className="secondary"
                    aria-label="Decrease quantity"
                    disabled={busy || pendingExisting.addQuantity <= 1}
                    onClick={() => adjustPendingQuantity(pendingExisting.addQuantity - 1)}
                  >
                    <Minus size={16}/>
                  </button>
                  <input
                    type="number"
                    min={1}
                    max={99}
                    inputMode="numeric"
                    aria-label="Quantity to add"
                    value={pendingExisting.addQuantity}
                    disabled={busy}
                    onChange={(event) => adjustPendingQuantity(Number.parseInt(event.target.value, 10))}
                  />
                  <button
                    type="button"
                    className="secondary"
                    aria-label="Increase quantity"
                    disabled={busy || pendingExisting.addQuantity >= 99}
                    onClick={() => adjustPendingQuantity(pendingExisting.addQuantity + 1)}
                  >
                    <Plus size={16}/>
                  </button>
                </div>
                <div className="scan-session-qty-presets">
                  {QUICK_ADD_QUANTITIES.map((qty) => (
                    <button
                      type="button"
                      key={qty}
                      className={pendingExisting.addQuantity === qty ? "chip active" : "chip"}
                      disabled={busy}
                      onClick={() => adjustPendingQuantity(qty)}
                    >
                      +{qty}
                    </button>
                  ))}
                </div>
              </div>
              <div className="scan-session-result-actions">
                <button type="submit" className="primary" disabled={busy}>
                  Add {pendingExisting.addQuantity} {unitLabel(pendingExisting.table, pendingExisting.addQuantity)}
                </button>
                <button type="button" className="secondary" disabled={busy} onClick={skipPendingExisting}>
                  Skip
                </button>
              </div>
              <p className="scan-session-confirm-hint">
                Scan this bottle again to +1, or scan the next bottle to add {pendingExisting.addQuantity} and continue.
              </p>
            </form>
          )}
          {lastResult && (
            <article className={`scan-session-result scan-session-result-${lastResult.action}`} aria-live="polite">
              <div className="scan-session-result-head">
                {resultIcon(lastResult.action)}
                <strong>{lastResult.name}</strong>
              </div>
              {lastResult.action === "added" ? (
                <p>Added</p>
              ) : lastResult.action === "updated" && lastResult.quantityBefore != null && lastResult.quantityAfter != null ? (
                <p>Already in vault · {lastResult.quantityBefore} → {lastResult.quantityAfter}</p>
              ) : lastResult.action === "needs_review" ? (
                <p>Added to review queue</p>
              ) : (
                <p>{lastResult.message}</p>
              )}
              {lastResult.action === "added" && lastResult.enrichmentQueued && (
                <p className="scan-session-enrichment">Enrichment queued in background</p>
              )}
              <div className="scan-session-result-actions">
                {(lastResult.action === "added" || lastResult.action === "updated") && lastResult.undo && onViewBottle ? (
                  <button
                    type="button"
                    className="secondary"
                    onClick={() => onViewBottle(lastResult.undo!.table, lastResult.undo!.id)}
                  >
                    View bottle
                  </button>
                ) : null}
                {lastResult.action === "needs_review" && onReview ? (
                  <button type="button" className="secondary" onClick={onReview}>
                    Review now
                  </button>
                ) : null}
              </div>
            </article>
          )}
          {error && <p className="error">{error}</p>}
          <div className="scan-session-actions">
            {lastUndo && (
              <button type="button" className="secondary" disabled={busy || paused} onClick={() => void undoLast()}>
                <RotateCcw size={16}/> Undo last
              </button>
            )}
          </div>
        </div>

        <aside className="scan-session-side">
          <section className="scan-session-stats">
            <h3>Session</h3>
            <dl>
              <div><dt>Total scans</dt><dd>{stats.total}</dd></div>
              <div><dt>Added</dt><dd>{stats.added}</dd></div>
              <div><dt>Updated</dt><dd>{stats.updated}</dd></div>
              <div><dt>Needs review</dt><dd>{stats.needsReview}</dd></div>
              <div><dt>Failed</dt><dd>{stats.failed}</dd></div>
            </dl>
          </section>
          <section className="scan-session-recent">
            <h3>Recent scans</h3>
            {recent.length === 0 ? <p className="scan-session-empty">Nothing scanned yet.</p> : (
              <ol>
                {recent.map((entry) => (
                  <li key={entry.id}>
                    <span className={`scan-session-recent-icon scan-session-recent-${entry.action}`}>
                      {resultIcon(entry.action)}
                    </span>
                    <div>
                      <strong>{entry.name}</strong>
                      <span>{resultLabel(entry.action)} · {relativeTime(entry.at)}</span>
                    </div>
                  </li>
                ))}
              </ol>
            )}
          </section>
        </aside>
      </div>
    </div>
  );
}

export function ScanSessionSummary({
  summary,
  onClose,
  onOpenMaintenance
}: {
  summary: SessionStats & { startedAt: number };
  onClose: () => void;
  onOpenMaintenance?: () => void;
}) {
  return (
    <section className="scan-session-summary">
      <span className="eyebrow">SHELF SCAN</span>
      <h2>Shelf scan complete</h2>
      <dl>
        <div><dt>Scans</dt><dd>{summary.total}</dd></div>
        <div><dt>Added</dt><dd>{summary.added}</dd></div>
        <div><dt>Updated</dt><dd>{summary.updated}</dd></div>
        <div><dt>Need review</dt><dd>{summary.needsReview}</dd></div>
        <div><dt>Failed</dt><dd>{summary.failed}</dd></div>
      </dl>
      <div className="scan-session-summary-actions">
        <button type="button" className="primary" onClick={onClose}>
          <ScanBarcode size={17}/> Back to inventory
        </button>
        {onOpenMaintenance && summary.needsReview > 0 && (
          <button type="button" className="secondary" onClick={onOpenMaintenance}>
            Open Import Review
          </button>
        )}
      </div>
    </section>
  );
}
