"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { prepareUpload } from "@/lib/client-image";
import { deleteMedia, updateMedia, uploadMedia, type MediaItem } from "../_actions/media";
import { ImageEditor } from "./image-editor";

export type { MediaItem };

function fmtSize(n: number) {
  return n > 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`;
}

/** Upload files (shrinking big ones in the browser first). Returns the new items. */
export async function uploadFiles(files: File[], onError: (msg: string) => void): Promise<MediaItem[]> {
  const out: MediaItem[] = [];
  for (const f of files) {
    try {
      const ready = await prepareUpload(f);
      const fd = new FormData();
      fd.append("files", ready);
      const r = await uploadMedia(fd);
      out.push(...r.items);
      if (!r.ok) onError(r.error);
    } catch (e) {
      onError(`${f.name}: ${e instanceof Error ? e.message : "upload failed"}`);
    }
  }
  return out;
}

export function Uploader({ onUploaded, compact }: { onUploaded: (items: MediaItem[]) => void; compact?: boolean }) {
  const [busy, setBusy] = useState(false);
  const [over, setOver] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);

  const go = async (files: File[]) => {
    if (!files.length) return;
    setBusy(true);
    setError(null);
    const items = await uploadFiles(files, setError);
    setBusy(false);
    onUploaded(items);
  };

  return (
    <div
      className={`uploader-inline${over ? " drag-over" : ""}`}
      style={compact ? { padding: "24px 16px" } : undefined}
      onDragOver={(e) => {
        e.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setOver(false);
        void go(Array.from(e.dataTransfer.files));
      }}
    >
      <h2>{busy ? "Uploading…" : "Drop files to upload"}</h2>
      <p>or</p>
      <button type="button" className="button button-hero" disabled={busy} onClick={() => input.current?.click()}>Select Files</button>
      <input ref={input} type="file" accept="image/jpeg,image/png,image/gif,image/webp,image/avif" multiple hidden onChange={(e) => void go(Array.from(e.target.files ?? []))} />
      <p>Images of any size: big photos are resized to 2560px and compressed to fit the 4 MB limit before upload.</p>
      {error ? <p style={{ color: "var(--wp-red)" }} role="alert">{error}</p> : null}
    </div>
  );
}

export function AttachmentDetails({
  item,
  onChange,
  onDelete,
  onEdited,
}: {
  item: MediaItem;
  onChange: (item: MediaItem) => void;
  onDelete?: (id: number) => void;
  onEdited?: (items: MediaItem[]) => void;
}) {
  const [draft, setDraft] = useState({ title: item.title, alt: item.alt, caption: item.caption });
  const [editing, setEditing] = useState(false);
  const save = (patch: Partial<typeof draft>) => {
    const next = { ...draft, ...patch };
    setDraft(next);
    onChange({ ...item, ...next });
    void updateMedia(item.id, next);
  };
  return (
    <div className="attachment-details">
      <h2>Attachment details</h2>
      <div className="clearfix">
        <div className="thumbnail">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={item.url} alt="" />
        </div>
        <div className="details">
          <div className="filename">{item.filename}</div>
          <div>{new Date(item.createdAt).toLocaleDateString()}</div>
          <div>{item.size ? fmtSize(item.size) : "Theme file"}</div>
          {item.width ? <div>{item.width} by {item.height} pixels</div> : null}
          {onEdited ? <button type="button" className="button-link" onClick={() => setEditing(true)}>Edit Image</button> : null}
          {onDelete && !item.external && item.size ? (
            <div>
              <button
                type="button"
                className="button-link-delete"
                onClick={async () => {
                  if (!confirm("You are about to permanently delete this item from your site.\nThis action cannot be undone.")) return;
                  await deleteMedia(item.id);
                  onDelete(item.id);
                }}
              >
                Delete permanently
              </button>
            </div>
          ) : null}
        </div>
      </div>
      <label>
        Alternative Text
        <textarea rows={2} value={draft.alt} onChange={(e) => setDraft({ ...draft, alt: e.target.value })} onBlur={(e) => save({ alt: e.target.value })} />
      </label>
      <p className="description">Describe the image for screen readers and search engines. Rank Math checks it for your focus keyword.</p>
      <label>
        Title
        <input type="text" value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} onBlur={(e) => save({ title: e.target.value })} />
      </label>
      <label>
        Caption
        <textarea rows={2} value={draft.caption} onChange={(e) => setDraft({ ...draft, caption: e.target.value })} onBlur={(e) => save({ caption: e.target.value })} />
      </label>
      <label>
        File URL
        <input type="text" readOnly value={item.url} onFocus={(e) => e.currentTarget.select()} />
      </label>
      {editing && onEdited ? (
        <ImageEditor
          item={item}
          onClose={() => setEditing(false)}
          onSaved={(items) => {
            setEditing(false);
            onEdited(items);
          }}
        />
      ) : null}
    </div>
  );
}

export function MediaModal({
  open,
  title = "Select or Upload Media",
  button = "Select",
  multiple = false,
  library,
  setLibrary,
  onClose,
  onSelect,
}: {
  open: boolean;
  title?: string;
  button?: string;
  multiple?: boolean;
  library: MediaItem[];
  setLibrary: (fn: (l: MediaItem[]) => MediaItem[]) => void;
  onClose: () => void;
  onSelect: (items: MediaItem[]) => void;
}) {
  const [tab, setTab] = useState<"upload" | "library">("library");
  const [selected, setSelected] = useState<number[]>([]);
  const [q, setQ] = useState("");
  // Start with nothing selected each time the modal opens.
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) setSelected([]);
  }
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  const shown = useMemo(() => {
    const s = q.trim().toLowerCase();
    return s ? library.filter((m) => `${m.filename} ${m.title} ${m.alt}`.toLowerCase().includes(s)) : library;
  }, [library, q]);
  if (!open) return null;
  const active = library.find((m) => m.id === selected[selected.length - 1]);

  return (
    <>
      <div className="media-modal-backdrop" onClick={onClose} />
      <div className="media-modal" role="dialog" aria-modal="true" aria-label={title}>
        <div className="media-frame-title">
          <h1>{title}</h1>
          <button type="button" className="media-modal-close" onClick={onClose} aria-label="Close dialog">×</button>
        </div>
        <div className="media-frame-router">
          <button type="button" className={tab === "upload" ? "active" : ""} onClick={() => setTab("upload")}>Upload files</button>
          <button type="button" className={tab === "library" ? "active" : ""} onClick={() => setTab("library")}>Media Library</button>
        </div>
        <div className="media-frame-body">
          <div className="media-frame-content">
            {tab === "upload" ? (
              <Uploader
                onUploaded={(items) => {
                  setLibrary((l) => [...items, ...l]);
                  setSelected(items.map((i) => i.id));
                  setTab("library");
                }}
              />
            ) : (
              <>
                <div style={{ display: "flex", justifyContent: "flex-end", marginBottom: 12 }}>
                  <input type="search" placeholder="Search media" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search media" />
                </div>
                <ul className="attachments">
                  {shown.map((m) => (
                    <li key={m.id}>
                      <button
                        type="button"
                        className={`attachment${selected.includes(m.id) ? " selected" : ""}`}
                        style={{ width: "100%" }}
                        aria-pressed={selected.includes(m.id)}
                        aria-label={m.alt || m.filename}
                        onClick={() =>
                          setSelected((s) => (multiple ? (s.includes(m.id) ? s.filter((x) => x !== m.id) : [...s, m.id]) : [m.id]))
                        }
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={m.url} alt="" loading="lazy" />
                      </button>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </div>
          <div className="media-sidebar">
            {active ? (
              <AttachmentDetails key={active.id} item={active} onChange={(it) => setLibrary((l) => l.map((x) => (x.id === it.id ? it : x)))} />
            ) : (
              <p style={{ marginTop: 24, color: "var(--wp-muted)" }}>Select an image to see its details.</p>
            )}
          </div>
        </div>
        <div className="media-frame-toolbar">
          {multiple && selected.length ? <span style={{ marginRight: "auto" }}>{selected.length} selected</span> : null}
          <button
            type="button"
            className="button button-primary button-large"
            disabled={!selected.length}
            onClick={() => onSelect(selected.map((id) => library.find((m) => m.id === id)!).filter(Boolean))}
          >
            {button}
          </button>
        </div>
      </div>
    </>
  );
}
