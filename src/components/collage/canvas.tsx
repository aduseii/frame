import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Plus, RotateCcw, Trash2, Upload, Lock } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { HiddenFileInput, useFilePicker } from "@/components/collage/file-input";
import {
  clampPan,
  collageGap,
  getAspect,
  getLayout,
  isLightColor,
  isSplit,
  logoPixelSize,
  photoDrawRect,
  polygonCentroid,
  scaleGap,
  slotRects,
  splitGeometries,
  type Rect,
} from "@/lib/layouts";
import { cn } from "@/lib/utils";
import { useCollage, type Logo, type Photo } from "@/store/use-collage";

const useIsoLayoutEffect =
  typeof window !== "undefined" ? useLayoutEffect : useEffect;

function useElementSize(ref: React.RefObject<HTMLElement | null>) {
  const [size, setSize] = useState({ w: 0, h: 0 });
  useIsoLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const apply = () => {
      const r = el.getBoundingClientRect();
      setSize({ w: r.width, h: r.height });
    };
    apply();
    const ro = new ResizeObserver(apply);
    ro.observe(el);
    return () => ro.disconnect();
  }, [ref]);
  return size;
}

type Lift = {
  from: number;
  over: number | null;
  x: number;
  y: number;
  src: string;
};

const SWAP_SLOP = 28;

function hitSlotIndex(x: number, y: number): number | null {
  if (typeof document === "undefined") return null;
  for (const el of document.elementsFromPoint(x, y)) {
    const slot = el instanceof Element ? el.closest("[data-slot-index]") : null;
    if (slot instanceof HTMLElement) {
      const n = Number(slot.dataset.slotIndex);
      if (Number.isInteger(n)) return n;
    }
  }
  return null;
}

export function Stage() {
  const hostRef = useRef<HTMLDivElement>(null);
  const { w, h } = useElementSize(hostRef);
  const aspectId = useCollage((s) => s.aspectId);
  const aspect = getAspect(aspectId);
  const fitted =
    w > 0 && h > 0
      ? (() => {
          const ar = aspect.w / aspect.h;
          let cw = w;
          let ch = cw / ar;
          if (ch > h) {
            ch = h;
            cw = ch * ar;
          }
          return { w: Math.max(1, Math.round(cw)), h: Math.max(1, Math.round(ch)) };
        })()
      : { w: 0, h: 0 };

  return (
    <div className="flex min-h-64 flex-1 p-4 lg:min-h-0">
      <div
        ref={hostRef}
        className="flex h-full w-full items-center justify-center"
      >
        {fitted.w > 0 ? (
          <CollageBoard width={fitted.w} height={fitted.h} />
        ) : null}
      </div>
    </div>
  );
}

function CollageBoard({ width, height }: { width: number; height: number }) {
  const layoutId = useCollage((s) => s.layoutId);
  const gap = useCollage((s) => s.gap);
  const radius = useCollage((s) => s.radius);
  const background = useCollage((s) => s.background);
  const logos = useCollage((s) => s.logos);
  const setSelection = useCollage((s) => s.setSelection);
  const addPhotos = useCollage((s) => s.addPhotos);
  const layout = getLayout(layoutId);
  const previewGap = collageGap(layout, width, height, gap);
  const previewRadius = scaleGap(radius, width);
  const split = isSplit(layout);
  const geos = split ? splitGeometries(layout, width, height, previewGap) : null;
  const gridRects = geos ? null : slotRects(layout, width, height, previewGap);
  const lightBackground = isLightColor(background);
  const [lift, setLift] = useState<Lift | null>(null);

  async function onFillRest(files: File[]) {
    try {
      const added = await addPhotos(files);
      if (added === 0) toast("No empty slots left");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not add photos");
    }
  }

  const ghost =
    lift && typeof document !== "undefined"
      ? createPortal(
          <div
            className="pointer-events-none fixed z-50 size-24 overflow-hidden rounded-md shadow-[0_16px_40px_rgb(0_0_0/0.5)] ring-2 ring-bg"
            style={{
              left: lift.x,
              top: lift.y,
              transform: "translate(-50%, -50%) rotate(3deg)",
            }}
          >
            <img src={lift.src} alt="" className="h-full w-full object-cover" />
          </div>,
          document.body,
        )
      : null;

  return (
    <>
    <div
      className="collage-board relative overflow-hidden select-none"
      style={{ width, height, backgroundColor: background }}
      onPointerDown={(e) => {
        if (e.target === e.currentTarget) setSelection({ type: "none" });
      }}
    >
      {geos ? (
        <div className="absolute inset-0 isolate">
          {geos.map((geo, index) => (
            <PhotoSlot
              key={index}
              index={index}
              slotSize={geo.rect}
              lightBackground={lightBackground}
              clipRect={geo.rect}
              clipPath={geo.css}
              foreground={geo.circle}
              anchor={polygonCentroid(
                geo.clip.map((p) => ({
                  x: (p.x - geo.rect.x) / geo.rect.w,
                  y: (p.y - geo.rect.y) / geo.rect.h,
                })),
              )}
              radius={0}
              lift={lift}
              onLiftChange={setLift}
              onFillRest={onFillRest}
            />
          ))}
        </div>
      ) : (
        <div
          className="absolute inset-0 grid"
          style={{
            gridTemplateColumns: `repeat(${layout.cols}, minmax(0, 1fr))`,
            gridTemplateRows: `repeat(${layout.rows}, minmax(0, 1fr))`,
            gap: previewGap,
          }}
        >
          {layout.cells.map((cell, index) => (
            <PhotoSlot
              key={index}
              index={index}
              slotSize={gridRects![index]!}
              lightBackground={lightBackground}
              col={cell.col}
              row={cell.row}
              colSpan={cell.colSpan}
              rowSpan={cell.rowSpan}
              radius={previewRadius}
              lift={lift}
              onLiftChange={setLift}
              onFillRest={onFillRest}
            />
          ))}
        </div>
      )}
      {logos.map((logo) => (
        <LogoMark
          key={logo.id}
          logo={logo}
          canvasW={width}
          canvasH={height}
        />
      ))}
    </div>
    {ghost}
    </>
  );
}

function PhotoSlot({
  index,
  slotSize,
  lightBackground,
  col,
  row,
  colSpan,
  rowSpan,
  radius,
  clipRect,
  clipPath,
  foreground,
  anchor,
  lift,
  onLiftChange,
  onFillRest,
}: {
  index: number;
  slotSize: Rect;
  lightBackground: boolean;
  col?: number;
  row?: number;
  colSpan?: number;
  rowSpan?: number;
  radius: number;
  clipRect?: Rect;
  clipPath?: string;
  foreground?: boolean;
  anchor?: { x: number; y: number };
  lift: Lift | null;
  onLiftChange: (lift: Lift | null) => void;
  onFillRest: (files: File[]) => void;
}) {
  const photo = useCollage((s) => s.photos[index]);
  const selection = useCollage((s) => s.selection);
  const setPhotoAt = useCollage((s) => s.setPhotoAt);
  const updatePhoto = useCollage((s) => s.updatePhoto);
  const clearPhoto = useCollage((s) => s.clearPhoto);
  const swapPhotos = useCollage((s) => s.swapPhotos);
  const setSelection = useCollage((s) => s.setSelection);
  const picker = useFilePicker();
  const slotRef = useRef<HTMLDivElement>(null);
  const drag = useRef<{
    pointerId: number;
    x: number;
    y: number;
    panX: number;
    panY: number;
    mode: "pan" | "swap";
  } | null>(null);
  const selected = selection.type === "slot" && selection.index === index;
  const lifting = lift?.from === index;
  const dropTarget = Boolean(lift && lift.over === index && lift.from !== index);

  useEffect(() => {
    const el = slotRef.current;
    if (!el || !photo) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const next = Math.min(
        4,
        Math.max(1, photo.zoom * (e.deltaY > 0 ? 0.94 : 1.06)),
      );
      const rect = el.getBoundingClientRect();
      const pan = clampPan(
        { ...photo, zoom: next },
        rect.width,
        rect.height,
      );
      updatePhoto(index, { zoom: next, ...pan });
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [photo, index, updatePhoto]);

  async function applyFiles(files: File[]) {
    const images = files.filter((f) => f.type.startsWith("image/"));
    if (!images[0]) return;
    try {
      await setPhotoAt(index, images[0]);
      if (images.length > 1) onFillRest(images.slice(1));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not add photo");
    }
  }

  function finishPointer(e: React.PointerEvent) {
    const d = drag.current;
    if (!d || d.pointerId !== e.pointerId) return;
    if (d.mode === "swap") {
      const over = hitSlotIndex(e.clientX, e.clientY);
      if (over !== null && over !== index) swapPhotos(index, over);
      onLiftChange(null);
    }
    drag.current = null;
  }

  return (
    <div
      ref={slotRef}
      data-slot-index={index}
      className={cn(
        "relative min-h-0 min-w-0 overflow-hidden",
        selected && !clipPath && !dropTarget && "ring-2 ring-accent ring-inset",
        (selected || dropTarget) && clipPath && "z-10",
        dropTarget && !clipPath && "ring-2 ring-accent ring-inset",
      )}
      style={
        clipRect && clipPath
          ? {
              position: "absolute",
              left: clipRect.x,
              top: clipRect.y,
              width: clipRect.w,
              height: clipRect.h,
              clipPath,
              zIndex: foreground ? 11 : undefined,
            }
          : {
              gridColumn: `${col} / span ${colSpan}`,
              gridRow: `${row} / span ${rowSpan}`,
              borderRadius: radius,
            }
      }
      onDragOver={(e) => {
        e.preventDefault();
        e.dataTransfer.dropEffect = "copy";
      }}
      onDrop={(e) => {
        e.preventDefault();
        applyFiles([...e.dataTransfer.files]);
      }}
    >
      <HiddenFileInput inputRef={picker.ref} onFiles={applyFiles} />
      {photo ? (
        <FilledSlot
          photo={photo}
          anchor={anchor}
          dimmed={lifting}
          onSelect={() => setSelection({ type: "slot", index })}
          onReplace={() => picker.open()}
          onClear={() => clearPhoto(index)}
          onReset={() => updatePhoto(index, { zoom: 1, panX: 0, panY: 0 })}
          onPointerDown={(e) => {
            if (e.button !== 0) return;
            e.currentTarget.setPointerCapture(e.pointerId);
            drag.current = {
              pointerId: e.pointerId,
              x: e.clientX,
              y: e.clientY,
              panX: photo.panX,
              panY: photo.panY,
              mode: "pan",
            };
            setSelection({ type: "slot", index });
          }}
          onPointerMove={(e) => {
            if (!drag.current || drag.current.pointerId !== e.pointerId) return;
            if (drag.current.mode === "swap") {
              onLiftChange({
                from: index,
                over: hitSlotIndex(e.clientX, e.clientY),
                x: e.clientX,
                y: e.clientY,
                src: photo.src,
              });
              return;
            }
            const rect = slotRef.current?.getBoundingClientRect();
            if (!rect) return;
            const panX =
              drag.current.panX + (e.clientX - drag.current.x) / rect.width;
            const panY =
              drag.current.panY + (e.clientY - drag.current.y) / rect.height;
            const next = clampPan(
              { ...photo, panX, panY },
              rect.width,
              rect.height,
            );
            updatePhoto(index, next);
            const dist = Math.hypot(
              e.clientX - drag.current.x,
              e.clientY - drag.current.y,
            );
            const over = hitSlotIndex(e.clientX, e.clientY);
            if (dist > SWAP_SLOP && over !== null && over !== index) {
              updatePhoto(index, {
                panX: drag.current.panX,
                panY: drag.current.panY,
              });
              drag.current.mode = "swap";
              onLiftChange({
                from: index,
                over,
                x: e.clientX,
                y: e.clientY,
                src: photo.src,
              });
            }
          }}
          onPointerUp={finishPointer}
        />
      ) : (
        <button
          type="button"
          aria-label="Add photo"
          onClick={() => picker.open()}
          className={cn(
            "relative size-full transition-colors duration-150",
            lightBackground
              ? "bg-black/5 text-black/60 hover:bg-black/10"
              : "bg-white/8 text-white/75 hover:bg-white/15",
            !clipPath && "border border-dashed border-current/40",
          )}
        >
          <span className="absolute flex -translate-x-1/2 -translate-y-1/2 flex-col items-center gap-1"
            style={{ left: `${(anchor?.x ?? 0.5) * 100}%`, top: `${(anchor?.y ?? 0.5) * 100}%` }}>
            <Plus className="size-4" strokeWidth={1.5} />
            {slotSize.w >= 72 && slotSize.h >= 72 && (
              <span className="whitespace-nowrap text-xs font-medium">Add photo</span>
            )}
          </span>
        </button>
      )}
      {selected && clipPath && !dropTarget ? (
        <div className="pointer-events-none absolute inset-0 bg-accent/15" />
      ) : null}
      {dropTarget ? (
        <div className="pointer-events-none absolute inset-0 bg-accent/25" />
      ) : null}
    </div>
  );
}

function FilledSlot({
  photo,
  anchor,
  dimmed,
  onSelect,
  onReplace,
  onClear,
  onReset,
  onPointerDown,
  onPointerMove,
  onPointerUp,
}: {
  photo: Photo;
  anchor?: { x: number; y: number };
  dimmed: boolean;
  onSelect: () => void;
  onReplace: () => void;
  onClear: () => void;
  onReset: () => void;
  onPointerDown: React.PointerEventHandler<HTMLDivElement>;
  onPointerMove: React.PointerEventHandler<HTMLDivElement>;
  onPointerUp: React.PointerEventHandler<HTMLDivElement>;
}) {
  const frameRef = useRef<HTMLDivElement>(null);
  const { w, h } = useElementSize(frameRef);
  const draw: Rect | null =
    w > 0 && h > 0
      ? photoDrawRect(photo, { x: 0, y: 0, w, h })
      : null;

  return (
    <div
      ref={frameRef}
      className={cn(
        "absolute inset-0 cursor-grab overflow-hidden touch-none active:cursor-grabbing",
        dimmed && "opacity-40",
      )}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      onClick={onSelect}
    >
      {draw ? (
        <img
          src={photo.src}
          alt=""
          draggable={false}
          className="absolute max-w-none"
          style={{
            left: draw.x,
            top: draw.y,
            width: draw.w,
            height: draw.h,
          }}
        />
      ) : null}
      <div
        className={cn(
          "absolute z-10 flex gap-1",
          anchor
            ? "-translate-x-1/2 -translate-y-1/2"
            : "inset-x-0 top-0 justify-end p-1.5",
        )}
        style={
          anchor
            ? { left: `${anchor.x * 100}%`, top: `${anchor.y * 100}%` }
            : undefined
        }
      >
        <Button
          type="button"
          size="icon-sm"
          variant="secondary"
          className="bg-bg/80 text-fg backdrop-blur-sm"
          aria-label="Replace photo"
          onPointerDown={(e) => e.stopPropagation()}
          onClick={(e) => {
            e.stopPropagation();
            onReplace();
          }}
        >
          <Upload />
        </Button>
        <Button
          type="button"
          size="icon-sm"
          variant="secondary"
          className="bg-bg/80 text-fg backdrop-blur-sm"
          aria-label="Reset crop"
          onPointerDown={(e) => e.stopPropagation()}
          onClick={(e) => {
            e.stopPropagation();
            onReset();
          }}
        >
          <RotateCcw />
        </Button>
        <Button
          type="button"
          size="icon-sm"
          variant="secondary"
          className="bg-bg/80 text-fg backdrop-blur-sm"
          aria-label="Remove photo"
          onPointerDown={(e) => e.stopPropagation()}
          onClick={(e) => {
            e.stopPropagation();
            onClear();
          }}
        >
          <Trash2 />
        </Button>
      </div>
    </div>
  );
}

function LogoMark({
  logo,
  canvasW,
  canvasH,
}: {
  logo: Logo;
  canvasW: number;
  canvasH: number;
}) {
  const selection = useCollage((s) => s.selection);
  const setSelection = useCollage((s) => s.setSelection);
  const updateLogo = useCollage((s) => s.updateLogo);
  const selected = selection.type === "logo" && selection.id === logo.id;
  const wrapRef = useRef<HTMLDivElement>(null);
  const { w, h } = logoPixelSize(logo, canvasW);
  const left = logo.x * canvasW;
  const top = logo.y * canvasH;
  const drag = useRef<{
    mode: "move" | "resize";
    pointerId: number;
    x: number;
    y: number;
    startX: number;
    startY: number;
    startW: number;
  } | null>(null);

  return (
    <div
      ref={wrapRef}
      className={cn(
        "absolute touch-none",
        selected ? "z-20" : "z-10",
        logo.locked ? "cursor-default" : "cursor-grab active:cursor-grabbing",
      )}
      style={{
        left,
        top,
        width: w,
        height: h,
        opacity: logo.opacity,
        filter: logo.shadow
          ? "drop-shadow(0 4px 10px rgb(0 0 0 / 0.35))"
          : undefined,
      }}
      onPointerDown={(e) => {
        if (e.button !== 0) return;
        e.stopPropagation();
        setSelection({ type: "logo", id: logo.id });
        if (logo.locked) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        drag.current = {
          mode: "move",
          pointerId: e.pointerId,
          x: e.clientX,
          y: e.clientY,
          startX: logo.x,
          startY: logo.y,
          startW: logo.width,
        };
      }}
      onPointerMove={(e) => {
        if (logo.locked) return;
        const d = drag.current;
        if (!d || d.pointerId !== e.pointerId) return;
        if (d.mode === "move") {
          const nx = d.startX + (e.clientX - d.x) / canvasW;
          const ny = d.startY + (e.clientY - d.y) / canvasH;
          updateLogo(logo.id, {
            x: Math.min(0.92, Math.max(-0.4, nx)),
            y: Math.min(0.92, Math.max(-0.4, ny)),
          });
        } else {
          const next = d.startW + (e.clientX - d.x) / canvasW;
          updateLogo(logo.id, {
            width: Math.min(0.7, Math.max(0.06, next)),
          });
        }
      }}
      onPointerUp={(e) => {
        if (drag.current?.pointerId === e.pointerId) drag.current = null;
      }}
    >
      <img
        src={logo.src}
        alt="Logo overlay"
        draggable={false}
        className={cn(
          "h-full w-full object-contain",
          selected ? "outline outline-2 outline-offset-2 outline-accent" : "",
        )}
      />
      {logo.locked ? (
        <span className="pointer-events-none absolute left-1 top-1 flex size-6 items-center justify-center rounded-md bg-bg/80 text-fg">
          <Lock className="size-3" />
        </span>
      ) : null}
      {selected && !logo.locked ? (
        <button
          type="button"
          aria-label="Resize logo"
          className="absolute -right-1.5 -bottom-1.5 size-4 rounded-full border border-bg bg-accent"
          onPointerDown={(e) => {
            e.stopPropagation();
            e.preventDefault();
            wrapRef.current?.setPointerCapture(e.pointerId);
            drag.current = {
              mode: "resize",
              pointerId: e.pointerId,
              x: e.clientX,
              y: e.clientY,
              startX: logo.x,
              startY: logo.y,
              startW: logo.width,
            };
          }}
        />
      ) : null}
    </div>
  );
}
