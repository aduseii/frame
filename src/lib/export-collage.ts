import {
  clampPan,
  collageGap,
  getAspect,
  getLayout,
  isSplit,
  logoPixelSize,
  photoDrawRect,
  scaleGap,
  slotRects,
  splitGeometries,
  type PhotoFrame,
  type Pt,
} from "@/lib/layouts";
import { loadImage } from "@/lib/image";
import type { Logo, Photo } from "@/store/use-collage";

export type ExportSnapshot = {
  layoutId: string;
  aspectId: string;
  gap: number;
  radius: number;
  background: string;
  photos: (Photo | null)[];
  logos: Logo[];
  longSide?: number;
};

function pathPolygon(ctx: CanvasRenderingContext2D, pts: Pt[]) {
  if (pts.length < 3) return;
  ctx.beginPath();
  ctx.moveTo(pts[0]!.x, pts[0]!.y);
  for (let i = 1; i < pts.length; i++) {
    ctx.lineTo(pts[i]!.x, pts[i]!.y);
  }
  ctx.closePath();
}

function roundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  const radius = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  if (radius <= 0) {
    ctx.rect(x, y, w, h);
    return;
  }
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

export async function exportCollage(snapshot: ExportSnapshot): Promise<Blob> {
  const layout = getLayout(snapshot.layoutId);
  const aspect = getAspect(snapshot.aspectId);
  const longSide = snapshot.longSide ?? 2048;
  const ar = aspect.w / aspect.h;
  const width = ar >= 1 ? longSide : Math.round(longSide * ar);
  const height = ar >= 1 ? Math.round(longSide / ar) : longSide;
  const gap = collageGap(layout, width, height, snapshot.gap);
  const radius = scaleGap(snapshot.radius, width);
  const geos = isSplit(layout)
    ? splitGeometries(layout, width, height, gap)
    : null;
  const rects = geos ? geos.map((g) => g.rect) : slotRects(layout, width, height, gap);

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Could not create a drawing surface");

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.fillStyle = snapshot.background;
  ctx.fillRect(0, 0, width, height);

  for (let i = 0; i < layout.slots; i++) {
    const photo = snapshot.photos[i];
    const slot = rects[i];
    if (!photo || !slot) continue;
    const img = await loadImage(photo.src);
    const frame: PhotoFrame = {
      naturalWidth: photo.naturalWidth,
      naturalHeight: photo.naturalHeight,
      zoom: photo.zoom,
      panX: photo.panX,
      panY: photo.panY,
    };
    const pan = clampPan(frame, slot.w, slot.h);
    const draw = photoDrawRect({ ...frame, ...pan }, slot);
    ctx.save();
    if (geos?.[i]?.circle) {
      ctx.beginPath();
      ctx.arc(slot.x + slot.w / 2, slot.y + slot.h / 2, slot.w / 2, 0, 2 * Math.PI);
    } else if (geos) {
      pathPolygon(ctx, geos[i]!.clip);
    } else {
      roundedRect(ctx, slot.x, slot.y, slot.w, slot.h, radius);
    }
    ctx.clip();
    ctx.drawImage(img, draw.x, draw.y, draw.w, draw.h);
    ctx.restore();
  }

  for (const logo of snapshot.logos) {
    const img = await loadImage(logo.src);
    const { w, h } = logoPixelSize(logo, width);
    const x = logo.x * width;
    const y = logo.y * height;
    ctx.save();
    if (logo.shadow) {
      ctx.shadowColor = "rgba(0,0,0,0.38)";
      ctx.shadowBlur = Math.max(8, w * 0.08);
      ctx.shadowOffsetY = Math.max(2, w * 0.02);
    }
    ctx.globalAlpha = logo.opacity;
    ctx.drawImage(img, x, y, w, h);
    ctx.restore();
  }

  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, "image/png"),
  );
  if (!blob) throw new Error("Could not encode the collage");
  return blob;
}
