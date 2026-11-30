"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { AttachmentDetails, Uploader, type MediaItem } from "./media-modal";

/** WordPress's media library grid: upload, filter, search, and an attachment details dialog. */
export function MediaLibrary({ initial, startWithUploader = false }: { initial: MediaItem[]; startWithUploader?: boolean }) {
  const [items, setItems] = useState(initial);
  const [showUpload, setShowUpload] = useState(startWithUploader);
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState<"all" | "uploaded" | "theme" | "noalt">("all");
  const [open, setOpen] = useState<number | null>(null);

  const shown = useMemo(() => {
    const s = q.trim().toLowerCase();
    return items.filter(
      (m) =>
        (filter === "all" || (filter === "uploaded" ? m.size > 0 && !m.url.startsWith("/uploads/") : filter === "theme" ? m.url.startsWith("/uploads/") : !m.alt)) &&
        (!s || `${m.filename} ${m.title} ${m.alt}`.toLowerCase().includes(s)),
    );
  }, [items, q, filter]);
  const idx = shown.findIndex((m) => m.id === open);
  const current = idx > -1 ? shown[idx] : null;

  return (
    <div className="wrap">
      <h1 className="wp-heading-inline">Media Library</h1>
      <button type="button" className="page-title-action" onClick={() => setShowUpload(!showUpload)}>Add New Media File</button>
      <hr className="wp-header-end" />
      {showUpload ? <Uploader onUploaded={(n) => setItems((l) => [...n, ...l])} /> : null}
      <div className="media-toolbar">
        <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
          <select value={filter} onChange={(e) => setFilter(e.target.value as typeof filter)} aria-label="Filter media">
            <option value="all">All media items</option>
            <option value="uploaded">Uploaded in the admin</option>
            <option value="theme">Imported from the old site</option>
            <option value="noalt">Missing alt text</option>
          </select>
          <span style={{ color: "var(--wp-muted)" }}>{shown.length} item{shown.length === 1 ? "" : "s"}</span>
        </div>
        <input type="search" placeholder="Search media" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search media" />
      </div>
      <ul className="attachments">
        {shown.map((m) => (
          <li key={m.id}>
            <button type="button" className="attachment" style={{ width: "100%" }} onClick={() => setOpen(m.id)} aria-label={m.alt || m.filename}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={m.url} alt="" loading="lazy" />
            </button>
          </li>
        ))}
      </ul>
      {shown.length === 0 ? <p>No media items found.</p> : null}

      {current ? (
        <>
          <div className="media-modal-backdrop" onClick={() => setOpen(null)} />
          <div className="media-modal" role="dialog" aria-modal="true" aria-label="Attachment details">
            <div className="media-frame-title">
              <h1>Attachment details</h1>
              <div>
                <button type="button" className="media-modal-close" disabled={idx <= 0} onClick={() => setOpen(shown[idx - 1].id)} aria-label="Previous">‹</button>
                <button type="button" className="media-modal-close" disabled={idx >= shown.length - 1} onClick={() => setOpen(shown[idx + 1].id)} aria-label="Next">›</button>
                <button type="button" className="media-modal-close" onClick={() => setOpen(null)} aria-label="Close dialog">×</button>
              </div>
            </div>
            <div className="media-frame-body">
              <div className="media-frame-content" style={{ display: "grid", placeItems: "center", background: "#f0f0f1" }}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={current.url} alt={current.alt} style={{ maxWidth: "100%", maxHeight: "70vh", objectFit: "contain" }} />
              </div>
              <div className="media-sidebar">
                <AttachmentDetails
                  key={current.id}
                  item={current}
                  onChange={(it) => setItems((l) => l.map((x) => (x.id === it.id ? it : x)))}
                  onDelete={(id) => {
                    setItems((l) => l.filter((x) => x.id !== id));
                    setOpen(null);
                  }}
                  onEdited={(n) => {
                    setItems((l) => [...n, ...l]);
                    setOpen(n[0]?.id ?? null);
                  }}
                />
                <p><Link href={current.url} target="_blank">View media file</Link></p>
              </div>
            </div>
          </div>
        </>
      ) : null}
    </div>
  );
}
