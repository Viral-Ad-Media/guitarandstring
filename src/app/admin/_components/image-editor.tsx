"use client";

import { useRef, useState } from "react";
import { applyEdit, type ImageEdit } from "@/lib/client-image";
import { uploadMedia, type MediaItem } from "../_actions/media";

type Crop = ImageEdit["crop"];
const FULL: Crop = { x: 0, y: 0, w: 1, h: 1 };
const RATIOS: { label: string; r: number | null }[] = [
  { label: "Free", r: null },
  { label: "1:1", r: 1 },
  { label: "4:3", r: 4 / 3 },
  { label: "16:9", r: 16 / 9 },
  { label: "3:2", r: 3 / 2 },
];

/**
 * WordPress-style "Edit Image": rotate, flip, crop (drag on the image) and scale. The result is
 * saved as a new media item ("-edited"), so posts using the original keep working.
 */
export function ImageEditor({ item, onClose, onSaved }: { item: MediaItem; onClose: () => void; onSaved: (items: MediaItem[]) => void }) {
  const [rotate, setRotate] = useState<ImageEdit["rotate"]>(0);
  const [flipH, setFlipH] = useState(false);
  const [flipV, setFlipV] = useState(false);
  const [crop, setCrop] = useState<Crop>(FULL);
  const [ratio, setRatio] = useState<number | null>(null);
  const [width, setWidth] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number; y: number } | null>(null);

  const turned = rotate === 90 || rotate === 270;
  const [dims, setDims] = useState({ w: item.width ?? 0, h: item.height ?? 0 });
  const natW = dims.w || 1;
  const natH = dims.h || 1;
  const outW = Math.round((turned ? natH : natW) * crop.w);
  const outH = Math.round((turned ? natW : natH) * crop.h);

  const pos = (e: React.PointerEvent) => {
    const r = box.current!.getBoundingClientRect();
    return { x: Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)), y: Math.min(1, Math.max(0, (e.clientY - r.top) / r.height)) };
  };

  const resetEdits = () => {
    setRotate(0);
    setFlipH(false);
    setFlipV(false);
    setCrop(FULL);
    setWidth(0);
  };

  const save = async () => {
    setBusy(true);
    setError(null);
    try {
      const file = await applyEdit(item.url, item.filename, { rotate, flipH, flipV, crop, width });
      const fd = new FormData();
      fd.append("files", file);
      const r = await uploadMedia(fd);
      if (!r.ok) throw new Error(r.error);
      onSaved(r.items.map((i) => ({ ...i, alt: item.alt, title: `${item.title} (edited)` })));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save the image.");
    } finally {
      setBusy(false);
    }
  };

  const transform = `rotate(${rotate}deg) scale(${flipH ? -1 : 1}, ${flipV ? -1 : 1})`;

  return (
    <>
      <div className="media-modal-backdrop" style={{ zIndex: 170000 }} onClick={onClose} />
      <div className="media-modal" style={{ zIndex: 170001 }} role="dialog" aria-modal="true" aria-label="Edit image">
        <div className="media-frame-title">
          <h1>Edit Image</h1>
          <button type="button" className="media-modal-close" onClick={onClose} aria-label="Close">×</button>
        </div>
        <div className="media-frame-body">
          <div className="media-frame-content" style={{ display: "grid", placeItems: "center", background: "#f0f0f1" }}>
            <div
              ref={box}
              style={{ position: "relative", display: "inline-block", touchAction: "none", cursor: "crosshair", userSelect: "none", maxWidth: "100%" }}
              onPointerDown={(e) => {
                (e.target as HTMLElement).setPointerCapture(e.pointerId);
                drag.current = pos(e);
                setCrop({ ...drag.current, w: 0, h: 0 });
              }}
              onPointerMove={(e) => {
                if (!drag.current) return;
                const p = pos(e);
                const s = drag.current;
                let w = Math.abs(p.x - s.x);
                let h = Math.abs(p.y - s.y);
                if (ratio && box.current) {
                  const r = box.current.getBoundingClientRect();
                  h = Math.min(h, ((w * r.width) / ratio) / r.height);
                  w = (h * r.height * ratio) / r.width;
                }
                setCrop({ x: p.x < s.x ? s.x - w : s.x, y: p.y < s.y ? s.y - h : s.y, w, h });
              }}
              onPointerUp={() => {
                drag.current = null;
                setCrop((c) => (c.w < 0.02 || c.h < 0.02 ? FULL : c));
              }}
            >
              {/* Preview: the rotated image is drawn on a canvas-free <img> inside a box sized to the rotated aspect. */}
              <div style={{ aspectRatio: `${turned ? natH : natW} / ${turned ? natW : natH}`, width: "min(70vw, 720px)", maxHeight: "60vh", display: "grid", placeItems: "center", overflow: "hidden" }}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={item.url}
                  alt=""
                  draggable={false}
                  onLoad={(e) => !dims.w && setDims({ w: e.currentTarget.naturalWidth, h: e.currentTarget.naturalHeight })}
                  style={{ transform, width: turned ? `${(natH / natW) * 100}%` : "100%", maxWidth: "none", pointerEvents: "none" }}
                />
              </div>
              {crop !== FULL ? (
                <div
                  style={{
                    position: "absolute", left: `${crop.x * 100}%`, top: `${crop.y * 100}%`, width: `${crop.w * 100}%`, height: `${crop.h * 100}%`,
                    outline: "2px dashed #fff", boxShadow: "0 0 0 9999px rgba(0,0,0,.5)", pointerEvents: "none",
                  }}
                />
              ) : null}
            </div>
          </div>
          <div className="media-sidebar">
            <div className="attachment-details">
              <h2>Rotate and flip</h2>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                <button type="button" className="button" onClick={() => { setRotate(((rotate + 270) % 360) as ImageEdit["rotate"]); setCrop(FULL); }}>↺ Rotate left</button>
                <button type="button" className="button" onClick={() => { setRotate(((rotate + 90) % 360) as ImageEdit["rotate"]); setCrop(FULL); }}>↻ Rotate right</button>
                <button type="button" className="button" onClick={() => setFlipH(!flipH)}>⇋ Flip horizontal</button>
                <button type="button" className="button" onClick={() => setFlipV(!flipV)}>⇵ Flip vertical</button>
              </div>
              <h2>Crop</h2>
              <p className="description">Drag on the image to select the area to keep.</p>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 4 }}>
                {RATIOS.map((r) => (
                  <button key={r.label} type="button" className={`button${ratio === r.r ? " button-primary" : ""}`} onClick={() => setRatio(r.r)}>{r.label}</button>
                ))}
              </div>
              {crop !== FULL ? <p><button type="button" className="button-link" onClick={() => setCrop(FULL)}>Clear selection</button></p> : null}
              <h2>Scale</h2>
              <label>
                Maximum width (px)
                <input type="number" min={0} value={width || ""} placeholder={String(outW || "")} onChange={(e) => setWidth(Number(e.target.value) || 0)} />
              </label>
              <p className="description">New size: {width && width < outW ? `${width} × ${Math.round((outH * width) / outW)}` : `${outW} × ${outH}`} px</p>
              {error ? <p style={{ color: "var(--wp-red)" }} role="alert">{error}</p> : null}
            </div>
          </div>
        </div>
        <div className="media-frame-toolbar">
          <button type="button" className="button" onClick={resetEdits} style={{ marginRight: "auto" }}>Restore original</button>
          <button type="button" className="button" onClick={onClose}>Cancel</button>
          <button type="button" className="button button-primary button-large" disabled={busy} onClick={save}>{busy ? "Saving…" : "Save as new image"}</button>
        </div>
      </div>
    </>
  );
}
