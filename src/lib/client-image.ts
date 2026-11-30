/**
 * Browser-side image helpers for the media library: shrink big photos before upload (so uploads
 * over the 4 MB server limit still work) and apply crop / rotate / flip edits.
 */
export const SERVER_LIMIT = 4 * 1024 * 1024;
const TARGET = 3.6 * 1024 * 1024;
const MAX_EDGE = 2560;

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Could not read the image."));
    img.src = src;
  });
}

function toBlob(canvas: HTMLCanvasElement, type: string, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("Could not encode the image."))), type, quality));
}

async function encode(canvas: HTMLCanvasElement, preferPng: boolean) {
  if (preferPng) {
    const png = await toBlob(canvas, "image/png", 1);
    if (png.size <= TARGET) return png;
  }
  for (const q of [0.9, 0.82, 0.74, 0.66, 0.58, 0.5]) {
    const b = await toBlob(canvas, "image/webp", q);
    if (b.size <= TARGET) return b;
  }
  return toBlob(canvas, "image/jpeg", 0.5);
}

function renamed(name: string, type: string, suffix = "") {
  const base = name.replace(/\.[^.]+$/, "");
  const ext = type === "image/png" ? "png" : type === "image/jpeg" ? "jpg" : "webp";
  return `${base}${suffix}.${ext}`;
}

/** Returns the file unchanged when it already fits, otherwise a resized, recompressed copy. */
export async function prepareUpload(file: File): Promise<File> {
  if (!file.type.startsWith("image/") || file.type === "image/gif") return file;
  const url = URL.createObjectURL(file);
  try {
    const img = await loadImage(url);
    const big = Math.max(img.naturalWidth, img.naturalHeight) > MAX_EDGE;
    if (file.size <= SERVER_LIMIT && !big) return file;
    const scale = Math.min(1, MAX_EDGE / Math.max(img.naturalWidth, img.naturalHeight));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(img.naturalWidth * scale);
    canvas.height = Math.round(img.naturalHeight * scale);
    canvas.getContext("2d")!.drawImage(img, 0, 0, canvas.width, canvas.height);
    const blob = await encode(canvas, file.type === "image/png" && file.size < 6 * 1024 * 1024);
    return new File([blob], renamed(file.name, blob.type), { type: blob.type });
  } finally {
    URL.revokeObjectURL(url);
  }
}

export type ImageEdit = {
  rotate: 0 | 90 | 180 | 270;
  flipH: boolean;
  flipV: boolean;
  /** Crop rectangle in fractions (0-1) of the rotated image. */
  crop: { x: number; y: number; w: number; h: number };
  /** Max width of the result, or 0 to keep. */
  width: number;
};

export async function applyEdit(src: string, name: string, edit: ImageEdit): Promise<File> {
  const img = await loadImage(src);
  const turned = edit.rotate === 90 || edit.rotate === 270;
  const rw = turned ? img.naturalHeight : img.naturalWidth;
  const rh = turned ? img.naturalWidth : img.naturalHeight;
  // 1. rotate + flip onto a full-size canvas
  const stage = document.createElement("canvas");
  stage.width = rw;
  stage.height = rh;
  const g = stage.getContext("2d")!;
  g.translate(rw / 2, rh / 2);
  g.rotate((edit.rotate * Math.PI) / 180);
  g.scale(edit.flipH ? -1 : 1, edit.flipV ? -1 : 1);
  g.drawImage(img, -img.naturalWidth / 2, -img.naturalHeight / 2);
  // 2. crop + scale
  const cx = Math.round(edit.crop.x * rw);
  const cy = Math.round(edit.crop.y * rh);
  const cw = Math.max(1, Math.round(edit.crop.w * rw));
  const ch = Math.max(1, Math.round(edit.crop.h * rh));
  const scale = edit.width > 0 && edit.width < cw ? edit.width / cw : 1;
  const out = document.createElement("canvas");
  out.width = Math.round(cw * scale);
  out.height = Math.round(ch * scale);
  out.getContext("2d")!.drawImage(stage, cx, cy, cw, ch, 0, 0, out.width, out.height);
  const blob = await encode(out, /\.png$/i.test(name));
  return new File([blob], renamed(name, blob.type, "-edited"), { type: blob.type });
}
