import { useCallback, useEffect, useState } from "react";
import {
  ArrowLeft, ChevronLeft, ChevronRight, CircleAlert, Copy, Eye, EyeOff,
  Link2, Pencil, Plus, Save, Share2, Shirt, Trash2, X
} from "lucide-react";
import { api } from "./api";
import { ImageField } from "./ImageField";
import { type MerchItem } from "./catalog";
import {
  buildMerchDeepLink,
  parseMerchIdFromSearch,
  syncMerchDeepLinkUrl
} from "./merch-deep-link";
import {
  buildMerchSharePayload,
  merchPhotos,
  shareOrCopyMerchLink
} from "./merch-share";

type MerchDraft = {
  name: string;
  description: string;
  suggested_donation: string;
  image_url: string;
  image_url_2: string;
  is_available: 0 | 1;
};

const EMPTY_DRAFT: MerchDraft = {
  name: "",
  description: "",
  suggested_donation: "",
  image_url: "",
  image_url_2: "",
  is_available: 1
};

function itemToDraft(item: MerchItem): MerchDraft {
  return {
    name: item.name ?? "",
    description: item.description ?? "",
    suggested_donation: item.suggested_donation ?? "",
    image_url: item.image_url ?? "",
    image_url_2: item.image_url_2 ?? "",
    is_available: item.is_available ? 1 : 0
  };
}

export function MerchPage({ admin, keeperName }: { admin: boolean; keeperName: string }) {
  const [items, setItems] = useState<MerchItem[]>([]);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);

  const [mode, setMode] = useState<"list" | "detail" | "create" | "edit">("list");
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [selectedItem, setSelectedItem] = useState<MerchItem | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState("");

  const [draft, setDraft] = useState<MerchDraft>(EMPTY_DRAFT);
  const [editorError, setEditorError] = useState("");
  const [activePhotoIdx, setActivePhotoIdx] = useState(0);
  const [lightboxOpen, setLightboxOpen] = useState(false);

  const [shareBusy, setShareBusy] = useState(false);
  const [shareFallbackUrl, setShareFallbackUrl] = useState("");

  const load = useCallback(() => {
    api<MerchItem[]>("/merch")
      .then((rows) => { setItems(rows); setError(""); })
      .catch((err) => setError(err instanceof Error ? err.message : "Could not load merch."));
  }, []);

  useEffect(() => { load(); }, [load]);

  // Drop Keeper-only create/edit views immediately if Keeper Mode locks.
  useEffect(() => {
    if (admin) return;
    if (mode === "create") {
      setMode("list");
      setEditorError("");
    } else if (mode === "edit") {
      setMode(selectedId != null ? "detail" : "list");
      setEditorError("");
    }
  }, [admin, mode, selectedId]);

  const openDetail = useCallback((item: MerchItem | number, historyMode: "replace" | "push" = "push") => {
    const id = typeof item === "number" ? item : item.id;
    setSelectedId(id);
    if (typeof item !== "number") setSelectedItem(item);
    setActivePhotoIdx(0);
    setLightboxOpen(false);
    setMode("detail");
    setShareFallbackUrl("");
    setEditorError("");
    setDetailError("");
    syncMerchDeepLinkUrl(window.location, window.history, id, historyMode);
  }, []);

  const closeDetail = useCallback((historyMode: "replace" | "push" = "replace") => {
    setSelectedId(null);
    setSelectedItem(null);
    setDetailError("");
    setActivePhotoIdx(0);
    setLightboxOpen(false);
    setMode("list");
    setShareFallbackUrl("");
    setEditorError("");
    syncMerchDeepLinkUrl(window.location, window.history, null, historyMode);
  }, []);

  // Open deep-linked merch item on first paint when URL carries ?merch=<id>.
  useEffect(() => {
    const fromUrl = parseMerchIdFromSearch(window.location.search);
    if (fromUrl == null) return;
    setSelectedId(fromUrl);
    setMode("detail");
  }, []);

  // Load focused merch item (guest-safe GET; Keepers can also inspect unavailable items).
  useEffect(() => {
    if (selectedId == null || (mode !== "detail" && mode !== "edit")) return;
    let cancelled = false;
    setDetailLoading(true);
    setDetailError("");
    api<MerchItem>(`/merch/${selectedId}`)
      .then((item) => {
        if (cancelled) return;
        setSelectedItem(item);
        setItems((current) => {
          const idx = current.findIndex((row) => row.id === item.id);
          if (idx < 0) return current;
          const next = current.slice();
          next[idx] = item;
          return next;
        });
      })
      .catch((err) => {
        if (cancelled) return;
        setSelectedItem(null);
        setDetailError(err instanceof Error ? err.message : "Merch item not found");
      })
      .finally(() => {
        if (!cancelled) setDetailLoading(false);
      });
    return () => { cancelled = true; };
  }, [selectedId, mode, admin]);

  // Browser Back from a merch deep link returns to the Merch shelf.
  useEffect(() => {
    function onPopState() {
      const fromUrl = parseMerchIdFromSearch(window.location.search);
      if (fromUrl == null) {
        setSelectedId(null);
        setSelectedItem(null);
        setLightboxOpen(false);
        setMode("list");
        setShareFallbackUrl("");
        return;
      }
      setSelectedId(fromUrl);
      setActivePhotoIdx(0);
      setLightboxOpen(false);
      setMode("detail");
    }
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  // Keyboard navigation for the full-size photo lightbox.
  const detailPhotos = selectedItem ? merchPhotos(selectedItem) : [];
  useEffect(() => {
    if (!lightboxOpen) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setLightboxOpen(false);
      } else if (e.key === "ArrowLeft" && activePhotoIdx > 0) {
        setActivePhotoIdx((idx) => Math.max(0, idx - 1));
      } else if (e.key === "ArrowRight" && activePhotoIdx < detailPhotos.length - 1) {
        setActivePhotoIdx((idx) => Math.min(detailPhotos.length - 1, idx + 1));
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [lightboxOpen, activePhotoIdx, detailPhotos.length]);

  function startCreate() {
    setDraft(EMPTY_DRAFT);
    setEditorError("");
    setShareFallbackUrl("");
    setMode("create");
  }

  function startEdit(item: MerchItem) {
    setSelectedId(item.id);
    setSelectedItem(item);
    setDraft(itemToDraft(item));
    setEditorError("");
    setShareFallbackUrl("");
    setMode("edit");
    syncMerchDeepLinkUrl(window.location, window.history, item.id, "replace");
  }

  async function saveCreate() {
    setBusy(true);
    setEditorError("");
    try {
      const created = await api<MerchItem>("/merch", {
        method: "POST",
        body: JSON.stringify(draft)
      });
      setDraft(EMPTY_DRAFT);
      setNotice("Merch added");
      load();
      openDetail(created, "push");
    } catch (err) {
      setEditorError(err instanceof Error ? err.message : "Could not save that item");
    } finally {
      setBusy(false);
    }
  }

  async function saveEdit() {
    if (selectedId == null) return;
    setBusy(true);
    setEditorError("");
    try {
      const updated = await api<MerchItem>(`/merch/${selectedId}`, {
        method: "PUT",
        body: JSON.stringify(draft)
      });
      setSelectedItem(updated);
      setActivePhotoIdx(0);
      setNotice("Merch updated");
      setMode("detail");
      load();
    } catch (err) {
      setEditorError(err instanceof Error ? err.message : "Could not update that item");
    } finally {
      setBusy(false);
    }
  }

  async function toggleAvailable(item: MerchItem) {
    try {
      const updated = await api<MerchItem>(`/merch/${item.id}`, {
        method: "PUT",
        body: JSON.stringify({ is_available: item.is_available ? 0 : 1 })
      });
      if (selectedId === item.id) setSelectedItem(updated);
      setNotice(updated.is_available ? "Marked available" : "Marked unavailable");
      load();
    } catch (err) {
      setNotice(err instanceof Error ? err.message : "Could not update that item");
    }
  }

  async function removeItem(item: MerchItem) {
    if (!confirm(`Remove “${item.name}”?`)) return;
    try {
      await api(`/merch/${item.id}`, { method: "DELETE" });
      if (selectedId === item.id) closeDetail();
      setNotice("Merch removed");
      load();
    } catch (err) {
      setNotice(err instanceof Error ? err.message : "Could not remove that item");
    }
  }

  function merchShareUrl(merchId: number) {
    return buildMerchDeepLink(window.location.origin, window.location.pathname || "/", merchId);
  }

  async function shareItem(item: MerchItem, preferCopy = false) {
    if (!item.is_available) {
      setNotice("Mark this item available before sharing a guest link");
      return;
    }
    setShareBusy(true);
    setShareFallbackUrl("");
    const url = merchShareUrl(item.id);
    const payload = buildMerchSharePayload(item, url);
    try {
      if (preferCopy) {
        const result = await shareOrCopyMerchLink(payload, {
          canShare: false,
          share: undefined
        });
        if (result === "copied") setNotice("Link copied");
        else {
          if (mode !== "detail" || selectedId !== item.id) openDetail(item, "push");
          setShareFallbackUrl(url);
          setNotice("Copy the link below");
        }
        return;
      }
      const result = await shareOrCopyMerchLink(payload);
      if (result === "shared") setNotice("Shared");
      else if (result === "copied") setNotice("Link copied");
      else if (result === "fallback") {
        if (mode !== "detail" || selectedId !== item.id) openDetail(item, "push");
        setShareFallbackUrl(url);
        setNotice("Copy the link below");
      }
    } finally {
      setShareBusy(false);
    }
  }

  function renderEditor(editing: boolean) {
    return (
      <>
        <section className="settings-card merch-editor">
          <div className="ai-settings-heading">
            <div>
              <span className="eyebrow">{editing ? "EDIT ITEM" : "NEW ITEM"}</span>
              <h3>{editing ? "Edit merch" : "Add merch"}</h3>
            </div>
            <button
              type="button"
              className="secondary"
              onClick={() => {
                setEditorError("");
                if (editing && selectedId != null) setMode("detail");
                else setMode("list");
              }}
            >
              <X size={16}/> Cancel
            </button>
          </div>

          {editorError ? <p className="error">{editorError}</p> : null}

          <label>
            <span>Name</span>
            <input
              value={draft.name}
              maxLength={120}
              onChange={(e) => setDraft({ ...draft, name: e.target.value })}
              placeholder="Smokey Barrel pint glass"
            />
          </label>
          <label>
            <span>Description</span>
            <textarea
              value={draft.description}
              onChange={(e) => setDraft({ ...draft, description: e.target.value })}
              placeholder="Sizes, materials, pickup notes, or how it's made"
            />
          </label>
          <label>
            <span>Suggested donation</span>
            <input
              value={draft.suggested_donation}
              maxLength={40}
              onChange={(e) => setDraft({ ...draft, suggested_donation: e.target.value })}
              placeholder="$15"
            />
          </label>

          <label className="merch-available-toggle">
            <input
              type="checkbox"
              checked={Boolean(draft.is_available)}
              onChange={(e) => setDraft({ ...draft, is_available: e.target.checked ? 1 : 0 })}
            />
            <span>Available on guest shelf</span>
          </label>

          <div className="merch-editor-photos">
            <div className="merch-editor-photo-slot">
              <span className="merch-photo-slot-label">Photo 1 (Primary)</span>
              <ImageField
                value={draft.image_url}
                onChange={(url) => setDraft((current) => ({ ...current, image_url: url }))}
              />
            </div>
            <div className="merch-editor-photo-slot">
              <span className="merch-photo-slot-label">Photo 2 (Optional — back or detail)</span>
              <ImageField
                value={draft.image_url_2}
                onChange={(url) => setDraft((current) => ({ ...current, image_url_2: url }))}
              />
            </div>
          </div>

          <div className="merch-editor-actions">
            <button
              type="button"
              className="primary"
              disabled={busy || !draft.name.trim()}
              onClick={() => void (editing ? saveEdit() : saveCreate())}
            >
              {editing ? <><Save size={17}/> Save changes</> : <><Plus size={17}/> Add item</>}
            </button>
            <button
              type="button"
              className="secondary"
              disabled={busy}
              onClick={() => {
                setEditorError("");
                if (editing && selectedId != null) setMode("detail");
                else setMode("list");
              }}
            >
              Cancel
            </button>
          </div>
        </section>
        {notice && <div className="toast" onAnimationEnd={() => setNotice("")}>{notice}</div>}
      </>
    );
  }

  if (mode === "create" && admin) {
    return renderEditor(false);
  }

  if (mode === "edit" && admin) {
    return renderEditor(true);
  }

  if (mode === "detail") {
    if (detailLoading && !selectedItem) {
      return <div className="empty-state"><Shirt size={38}/><h3>Loading merch…</h3></div>;
    }

    if (detailError || !selectedItem) {
      return (
        <section className="merch-detail">
          <button type="button" className="secondary back-button" onClick={() => closeDetail()}>
            <ArrowLeft size={16}/> Back to merch
          </button>
          <div className="ai-error load-error">
            <CircleAlert/>
            <div>
              <strong>Merch item not found</strong>
              <span>{detailError || "That item is unavailable."}</span>
            </div>
          </div>
        </section>
      );
    }

    const photos = merchPhotos(selectedItem);
    const safeIdx = Math.min(activePhotoIdx, Math.max(0, photos.length - 1));
    const currentPhoto = photos[safeIdx] ?? "";
    const available = Boolean(selectedItem.is_available);

    return (
      <>
        <section className="merch-detail">
          <button type="button" className="secondary back-button" onClick={() => closeDetail()}>
            <ArrowLeft size={16}/> Back to merch
          </button>

          <div className="merch-detail-hero">
            <div className="merch-photo-gallery">
              {currentPhoto ? (
                <button
                  type="button"
                  className="merch-photo-stage"
                  onClick={() => setLightboxOpen(true)}
                  aria-label={`View full-size photo ${safeIdx + 1} of ${selectedItem.name}`}
                >
                  <img src={currentPhoto} alt={`${selectedItem.name} — photo ${safeIdx + 1}`}/>
                </button>
              ) : (
                <div className="merch-photo-stage merch-photo-empty">
                  <Shirt size={44}/>
                </div>
              )}

              {photos.length > 1 ? (
                <div className="merch-photo-thumbs" role="tablist" aria-label="Item photos">
                  {photos.map((photoUrl, idx) => (
                    <button
                      key={photoUrl}
                      type="button"
                      role="tab"
                      aria-selected={idx === safeIdx}
                      aria-label={`Photo ${idx + 1}`}
                      className={`merch-photo-thumb${idx === safeIdx ? " active" : ""}`}
                      onClick={() => setActivePhotoIdx(idx)}
                    >
                      <img src={photoUrl} alt=""/>
                    </button>
                  ))}
                </div>
              ) : null}
            </div>

            <div className="merch-detail-info">
              <span className="eyebrow">THE MERCH SHELF</span>
              <h1>{selectedItem.name}</h1>
              {selectedItem.suggested_donation ? (
                <span className="merch-detail-price">{selectedItem.suggested_donation}</span>
              ) : null}
              {!available ? (
                <p className="event-draft-badge">Currently unavailable — hidden from guests</p>
              ) : null}
              {selectedItem.description ? (
                <p className="event-detail-body">{selectedItem.description}</p>
              ) : null}
              {!admin ? (
                <p className="merch-detail-note">Interested? Ask {keeperName} at the bar.</p>
              ) : null}

              <div className="event-detail-actions">
                {available ? (
                  <>
                    <button type="button" className="primary" disabled={shareBusy} onClick={() => void shareItem(selectedItem)}>
                      <Share2 size={17}/> Share
                    </button>
                    <button type="button" className="secondary" disabled={shareBusy} onClick={() => void shareItem(selectedItem, true)}>
                      <Copy size={17}/> Copy link
                    </button>
                  </>
                ) : (
                  <button type="button" className="secondary" disabled title="Mark this item available to share a guest link">
                    <Link2 size={17}/> Share unavailable
                  </button>
                )}

                {admin ? (
                  <>
                    <button type="button" className="secondary" onClick={() => startEdit(selectedItem)}>
                      <Pencil size={17}/> Edit
                    </button>
                    <button type="button" className="secondary" onClick={() => void toggleAvailable(selectedItem)}>
                      {available ? <><EyeOff size={17}/> Mark unavailable</> : <><Eye size={17}/> Mark available</>}
                    </button>
                    <button type="button" className="secondary danger" onClick={() => void removeItem(selectedItem)}>
                      <Trash2 size={17}/> Remove
                    </button>
                  </>
                ) : null}
              </div>

              {shareFallbackUrl ? (
                <label className="event-share-fallback">
                  <span>Link</span>
                  <input readOnly value={shareFallbackUrl} onFocus={(e) => e.currentTarget.select()}/>
                </label>
              ) : null}
            </div>
          </div>
        </section>

        {lightboxOpen && currentPhoto ? (
          <div
            className="modal-backdrop gallery-lightbox"
            role="dialog"
            aria-modal="true"
            aria-label={`${selectedItem.name} photo ${safeIdx + 1}`}
            onClick={(e) => { if (e.target === e.currentTarget) setLightboxOpen(false); }}
          >
            <button type="button" className="icon-button lightbox-close" onClick={() => setLightboxOpen(false)} aria-label="Close">
              <X/>
            </button>
            {safeIdx > 0 ? (
              <button
                type="button"
                className="icon-button lightbox-nav prev"
                onClick={() => setActivePhotoIdx(safeIdx - 1)}
                aria-label="Previous photo"
              >
                <ChevronLeft/>
              </button>
            ) : null}
            {safeIdx < photos.length - 1 ? (
              <button
                type="button"
                className="icon-button lightbox-nav next"
                onClick={() => setActivePhotoIdx(safeIdx + 1)}
                aria-label="Next photo"
              >
                <ChevronRight/>
              </button>
            ) : null}
            <figure className="lightbox-stage">
              <img src={currentPhoto} alt={`${selectedItem.name} — photo ${safeIdx + 1}`}/>
              <figcaption>
                <strong>{selectedItem.name}</strong>
                {photos.length > 1 ? <span>{` (${safeIdx + 1} / ${photos.length})`}</span> : null}
              </figcaption>
            </figure>
          </div>
        ) : null}

        {notice && <div className="toast" onAnimationEnd={() => setNotice("")}>{notice}</div>}
      </>
    );
  }

  return <>
    <div className="page-title">
      <span className="eyebrow">THE MERCH SHELF</span>
      <h1>Take the bar home.</h1>
      <p>{admin ? "Anything listed here shows on guest devices when the Merch tab is enabled." : `Suggested donations only — nothing is for sale. Ask ${keeperName}.`}</p>
    </div>

    {error && <div className="ai-error load-error"><CircleAlert/><div><strong>Could not load merch</strong><span>{error}</span></div><button className="secondary" onClick={load}>Retry</button></div>}

    {admin && (
      <div className="toolbar">
        <button type="button" className="primary" onClick={startCreate}>
          <Plus size={17}/> Add merch
        </button>
      </div>
    )}

    {!items.length ? <div className="empty-state"><Shirt size={38}/><h3>Nothing on the shelf</h3><p>{admin ? "Add the first item." : "No merch listed right now."}</p></div> :
      <div className="merch-grid">{items.map((item) => {
        const photos = merchPhotos(item);
        const primaryPhoto = photos[0] ?? "";
        return (
          <article
            className={`merch-card${item.is_available ? "" : " merch-unavailable"}`}
            key={item.id}
            onClick={() => openDetail(item)}
          >
            <div className="merch-thumb">
              {primaryPhoto ? <img src={primaryPhoto} alt={item.name}/> : <Shirt size={30}/>}
              {photos.length > 1 ? <span className="merch-thumb-count" aria-label={`${photos.length} photos`}>{photos.length}</span> : null}
            </div>
            <div className="merch-card-body">
              <h3>{item.name}</h3>
              {item.suggested_donation ? <span className="merch-price">{item.suggested_donation}</span> : null}
              {item.description ? <p>{item.description}</p> : null}
              {!item.is_available ? <small>Currently unavailable</small> : null}
            </div>
            <div className="card-actions" onClick={(e) => e.stopPropagation()}>
              {item.is_available ? (
                <button
                  type="button"
                  className="icon-button"
                  aria-label={`Share ${item.name}`}
                  disabled={shareBusy}
                  onClick={() => void shareItem(item)}
                >
                  <Share2 size={17}/>
                </button>
              ) : null}
              {admin ? (
                <>
                  <button
                    type="button"
                    className="icon-button"
                    aria-label={`Edit ${item.name}`}
                    onClick={() => startEdit(item)}
                  >
                    <Pencil size={17}/>
                  </button>
                  <button
                    type="button"
                    className="icon-button"
                    aria-label={item.is_available ? "Mark unavailable" : "Mark available"}
                    onClick={() => void toggleAvailable(item)}
                  >
                    {item.is_available ? <Eye size={17}/> : <EyeOff size={17}/>}
                  </button>
                  <button
                    type="button"
                    className="icon-button danger"
                    aria-label={`Remove ${item.name}`}
                    onClick={() => void removeItem(item)}
                  >
                    <Trash2 size={17}/>
                  </button>
                </>
              ) : null}
            </div>
          </article>
        );
      })}</div>}

    {notice && <div className="toast" onAnimationEnd={() => setNotice("")}>{notice}</div>}
  </>;
}
