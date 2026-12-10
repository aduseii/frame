import { useState } from "react";
import { Check, Lock, Sticker, Trash2, Unlock } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Slider } from "@/components/ui/slider";
import { HiddenFileInput, useFilePicker } from "@/components/collage/file-input";
import {
  ASPECTS,
  BACKGROUNDS,
  SLOT_COUNTS,
  STYLE_KINDS,
  customLayoutId,
  parseAspect,
  type StyleKind,
  getLayout,
  isLightColor,
  isSplit,
  layoutsForSlots,
} from "@/lib/layouts";
import { cn } from "@/lib/utils";
import { useCollage } from "@/store/use-collage";

function Field({
  label,
  value,
  children,
}: {
  label: string;
  value?: string;
  children: React.ReactNode;
}) {
  return (
    <section className="space-y-2">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="text-xs font-medium text-muted">{label}</h2>
        {value ? <span className="text-xs tabular-nums text-subtle">{value}</span> : null}
      </div>
      {children}
    </section>
  );
}

function LayoutThumb({
  layoutId,
  selected,
  onClick,
}: {
  layoutId: string;
  selected: boolean;
  onClick: () => void;
}) {
  const layout = getLayout(layoutId);
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={selected}
      aria-label={layout.label}
      className={cn(
        "rounded-md p-1 transition-colors duration-150",
        layout.slots === 3
          ? "h-12 w-9"
          : layout.slots === 2 || layout.slots === 5
            ? "h-11 w-11"
            : "h-11 w-14",
        selected ? "bg-accent text-accent-fg" : "bg-surface-2 text-muted hover:text-fg",
      )}
    >
      {layout.clips ? (
        <svg viewBox="0 0 100 100" className="h-full w-full" aria-hidden="true">
          {layout.clips.map((poly, i) =>
            layout.reactionInset && i === 1 ? (
              <circle
                key={i}
                cx={75}
                cy={75}
                r={20}
                className={
                  selected ? "fill-accent-fg stroke-accent" : "fill-muted stroke-surface-2"
                }
                strokeWidth={3}
              />
            ) : (
              <polygon
                key={i}
                points={poly.map(([x, y]) => `${x * 100},${y * 100}`).join(" ")}
                className={
                  selected ? "fill-accent-fg/80 stroke-accent" : "fill-fg/35 stroke-surface-2"
                }
                strokeWidth={3}
                vectorEffect="non-scaling-stroke"
              />
            ),
          )}
        </svg>
      ) : (
        <span
          className="grid h-full w-full gap-px"
          style={{
            gridTemplateColumns: `repeat(${layout.cols}, minmax(0, 1fr))`,
            gridTemplateRows: `repeat(${layout.rows}, minmax(0, 1fr))`,
          }}
        >
          {layout.cells.map((c, i) => (
            <span
              key={i}
              className={cn("rounded-sm", selected ? "bg-accent-fg/80" : "bg-fg/35")}
              style={{
                gridColumn: `${c.col} / span ${c.colSpan}`,
                gridRow: `${c.row} / span ${c.rowSpan}`,
              }}
            />
          ))}
        </span>
      )}
    </button>
  );
}

export function SlotPicker() {
  const layoutId = useCollage((s) => s.layoutId);
  const setSlotCount = useCollage((s) => s.setSlotCount);
  const setLayoutId = useCollage((s) => s.setLayoutId);
  const layout = getLayout(layoutId);
  const customLayouts = useCollage((s) => s.customLayouts);
  const hiddenLayouts = useCollage((s) => s.hiddenLayouts);
  const variants = layoutsForSlots(layout.slots, customLayouts, hiddenLayouts);

  return (
    <div className="flex flex-col gap-6">
      <Field label="Slots">
        <div className="grid grid-cols-4 gap-1">
          {SLOT_COUNTS.map((n) => (
            <button
              key={n}
              type="button"
              onClick={() => setSlotCount(n)}
              aria-pressed={layout.slots === n}
              className={cn(
                "h-11 rounded-md text-sm font-medium transition-colors duration-150",
                layout.slots === n
                  ? "bg-accent text-accent-fg"
                  : "bg-surface-2 text-muted hover:text-fg",
              )}
            >
              {n}
            </button>
          ))}
        </div>
      </Field>

      <Field label="Arrange" value={layout.label}>
        <div className="flex flex-wrap gap-2">
          {variants.map((item) => (
            <LayoutThumb
              key={item.id}
              layoutId={item.id}
              selected={item.id === layoutId}
              onClick={() => setLayoutId(item.id)}
            />
          ))}
        </div>
        <StyleEditor slots={layout.slots} canDelete={variants.length > 1} />
      </Field>
    </div>
  );
}

const editorInput = "h-9 min-w-0 rounded-md border border-border bg-surface-2 px-2 text-sm";

function StyleEditor({
  slots,
  canDelete,
}: {
  slots: ReturnType<typeof getLayout>["slots"];
  canDelete: boolean;
}) {
  const layoutId = useCollage((s) => s.layoutId);
  const saveLayout = useCollage((s) => s.saveLayout);
  const deleteLayout = useCollage((s) => s.deleteLayout);
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState("");
  const [kind, setKind] = useState<StyleKind>("rows");

  return (
    <>
      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          size="sm"
          variant="secondary"
          aria-expanded={editing}
          onClick={() => setEditing(!editing)}
        >
          {editing ? "Close" : "New style"}
        </Button>
        <Button
          type="button"
          size="sm"
          variant="secondary"
          disabled={!canDelete}
          aria-label={`Delete ${getLayout(layoutId).label}`}
          onClick={() => deleteLayout(layoutId)}
        >
          Delete
        </Button>
      </div>
      {editing && (
        <form
          className="space-y-2"
          onSubmit={(event) => {
            event.preventDefault();
            saveLayout(customLayoutId(slots, kind, name));
            setName("");
            setEditing(false);
          }}
        >
          <input
            aria-label="Style name"
            placeholder={`${slots} photos`}
            maxLength={50}
            className={`w-full ${editorInput}`}
            value={name}
            onChange={(event) => setName(event.target.value)}
          />
          <div className="flex flex-wrap gap-1">
            {(Object.keys(STYLE_KINDS) as StyleKind[]).map((option) => (
              <Button
                key={option}
                type="button"
                size="sm"
                variant={kind === option ? "default" : "secondary"}
                aria-pressed={kind === option}
                onClick={() => setKind(option)}
              >
                {STYLE_KINDS[option]}
              </Button>
            ))}
          </div>
          <Button type="submit" size="sm">
            Create {slots}-up
          </Button>
        </form>
      )}
    </>
  );
}

function ShapePicker() {
  const aspectId = useCollage((s) => s.aspectId);
  const customAspects = useCollage((s) => s.customAspects);
  const setAspectId = useCollage((s) => s.setAspectId);
  const saveAspect = useCollage((s) => s.saveAspect);
  const deleteAspect = useCollage((s) => s.deleteAspect);
  const [width, setWidth] = useState("2");
  const [height, setHeight] = useState("3");
  const [error, setError] = useState(false);

  return (
    <Field label="Shape">
      <div className="flex flex-wrap gap-1">
        {[...ASPECTS.map((aspect) => aspect.id), ...customAspects].map((id) => (
          <Button
            key={id}
            type="button"
            size="sm"
            aria-pressed={aspectId === id}
            variant={aspectId === id ? "default" : "secondary"}
            onClick={() => setAspectId(id)}
          >
            {id}
          </Button>
        ))}
      </div>
      <form
        className="flex items-center gap-1.5"
        onSubmit={(event) => {
          event.preventDefault();
          const aspect = parseAspect(`${width.trim()}:${height.trim()}`);
          setError(!aspect);
          if (aspect) saveAspect(aspect.id);
        }}
      >
        <input
          aria-label="Ratio width"
          aria-invalid={error}
          inputMode="decimal"
          maxLength={9}
          className={`w-full ${editorInput}`}
          value={width}
          onChange={(event) => {
            setWidth(event.target.value);
            setError(false);
          }}
        />
        <span aria-hidden="true">:</span>
        <input
          aria-label="Ratio height"
          aria-invalid={error}
          inputMode="decimal"
          maxLength={9}
          className={`w-full ${editorInput}`}
          value={height}
          onChange={(event) => {
            setHeight(event.target.value);
            setError(false);
          }}
        />
        <Button type="submit" size="sm" variant="secondary" aria-label="Save ratio">
          Save
        </Button>
      </form>
      {error && (
        <p role="alert" className="text-xs text-muted">
          Use positive numbers up to 10,000 and a ratio from 1:20 to 20:1.
        </p>
      )}
      {customAspects.includes(aspectId) && (
        <Button
          type="button"
          size="sm"
          variant="secondary"
          aria-label={`Delete ${aspectId}`}
          onClick={() => deleteAspect(aspectId)}
        >
          Delete ratio
        </Button>
      )}
    </Field>
  );
}

export function CanvasSettings({ showShape = true }: { showShape?: boolean }) {
  const layoutId = useCollage((s) => s.layoutId);
  const gap = useCollage((s) => s.gap);
  const radius = useCollage((s) => s.radius);
  const background = useCollage((s) => s.background);
  const setGap = useCollage((s) => s.setGap);
  const setRadius = useCollage((s) => s.setRadius);
  const setBackground = useCollage((s) => s.setBackground);
  const split = isSplit(getLayout(layoutId));

  return (
    <div className="flex flex-col gap-6">
      {showShape && <ShapePicker />}

      <Field label="Gap" value={`${gap}`}>
        <Slider value={gap} min={0} max={48} step={1} onValueChange={setGap} />
      </Field>

      {split ? null : (
        <Field label="Corners" value={`${radius}`}>
          <Slider value={radius} min={0} max={32} step={1} onValueChange={setRadius} />
        </Field>
      )}

      <Field label="Background">
        <div className="flex flex-wrap items-center gap-2">
          {BACKGROUNDS.map((swatch) => {
            const active = background.toLowerCase() === swatch.value;
            return (
              <button
                key={swatch.id}
                type="button"
                aria-label={swatch.label}
                aria-pressed={active}
                onClick={() => setBackground(swatch.value)}
                className={cn(
                  "flex size-10 items-center justify-center rounded-md border border-border",
                  active && "ring-2 ring-accent ring-offset-2 ring-offset-bg",
                )}
                style={{ backgroundColor: swatch.value }}
              >
                {active ? (
                  <Check
                    className={cn(
                      "size-4",
                      isLightColor(swatch.value) ? "text-accent-fg" : "text-fg",
                    )}
                  />
                ) : null}
              </button>
            );
          })}
          <label className="relative size-10 overflow-hidden rounded-md border border-border bg-surface-2">
            <span className="sr-only">Custom background</span>
            <input
              type="color"
              value={background}
              onChange={(e) => setBackground(e.target.value)}
              className="absolute inset-0 cursor-pointer opacity-0"
            />
            <span
              className="pointer-events-none absolute inset-1 rounded-sm"
              style={{ backgroundColor: background }}
            />
          </label>
        </div>
      </Field>
    </div>
  );
}

export function LeftRail() {
  return (
    <div className="flex flex-col gap-6">
      <ShapePicker />
      <SlotPicker />
      <CanvasSettings showShape={false} />
    </div>
  );
}

export function Inspector() {
  const selection = useCollage((s) => s.selection);
  const photos = useCollage((s) => s.photos);
  const logos = useCollage((s) => s.logos);
  const layout = getLayout(useCollage((s) => s.layoutId));
  const updatePhoto = useCollage((s) => s.updatePhoto);
  const updateLogo = useCollage((s) => s.updateLogo);
  const setLogoLocked = useCollage((s) => s.setLogoLocked);
  const removeLogo = useCollage((s) => s.removeLogo);
  const placeSelectedLogo = useCollage((s) => s.placeSelectedLogo);
  const clearPhotos = useCollage((s) => s.clearPhotos);
  const clearLogos = useCollage((s) => s.clearLogos);
  const addLogo = useCollage((s) => s.addLogo);
  const logoPicker = useFilePicker();

  const filled = photos.slice(0, layout.slots).filter(Boolean).length;
  const selectedPhoto = selection.type === "slot" ? photos[selection.index] : null;
  const selectedLogo = selection.type === "logo" ? logos.find((l) => l.id === selection.id) : null;

  async function onLogoFiles(files: File[]) {
    const file = files[0];
    if (!file) return;
    try {
      await addLogo(file);
      toast("Logo added — drag to place, then lock it");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not add logo");
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <HiddenFileInput inputRef={logoPicker.ref} onFiles={onLogoFiles} />

      {selectedPhoto && selection.type === "slot" ? (
        <Field label={`Photo ${selection.index + 1}`} value={`${selectedPhoto.zoom.toFixed(2)}×`}>
          <p className="text-sm text-muted">
            Drag to reposition. Scroll or use the slider to zoom.
          </p>
          <Slider
            value={selectedPhoto.zoom}
            min={1}
            max={4}
            step={0.01}
            onValueChange={(zoom) => updatePhoto(selection.index, { zoom })}
          />
        </Field>
      ) : null}

      {selectedLogo ? (
        <>
          <Field label="Position">
            <p className="text-sm text-muted">
              {selectedLogo.locked
                ? "Locked in place. Unlock to move or resize."
                : "Drag on the canvas, then lock so it stays put."}
            </p>
            <Button
              type="button"
              variant={selectedLogo.locked ? "default" : "secondary"}
              className="w-full"
              onClick={() => setLogoLocked(selectedLogo.id, !selectedLogo.locked)}
            >
              {selectedLogo.locked ? <Unlock /> : <Lock />}
              {selectedLogo.locked ? "Unlock logo" : "Lock position"}
            </Button>
          </Field>
          <Field label="Logo size" value={`${Math.round(selectedLogo.width * 100)}%`}>
            <Slider
              value={selectedLogo.width}
              min={0.06}
              max={0.7}
              step={0.01}
              onValueChange={(width) => updateLogo(selectedLogo.id, { width })}
              disabled={selectedLogo.locked}
            />
          </Field>
          <Field label="Opacity" value={`${Math.round(selectedLogo.opacity * 100)}%`}>
            <Slider
              value={selectedLogo.opacity}
              min={0.15}
              max={1}
              step={0.01}
              onValueChange={(opacity) => updateLogo(selectedLogo.id, { opacity })}
            />
          </Field>
          <Field label="Place">
            <div
              className={cn(
                "grid grid-cols-3 gap-1",
                selectedLogo.locked && "pointer-events-none opacity-40",
              )}
            >
              {(
                [
                  ["tl", "Top left"],
                  ["center", "Center"],
                  ["tr", "Top right"],
                  ["bl", "Bottom left"],
                  ["br", "Bottom right"],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => placeSelectedLogo(id)}
                  className="h-9 rounded-md bg-surface-2 text-xs font-medium text-muted hover:text-fg"
                >
                  {label}
                </button>
              ))}
            </div>
          </Field>
          <div className="flex flex-col gap-2">
            <Button
              type="button"
              variant={selectedLogo.shadow ? "default" : "secondary"}
              onClick={() => updateLogo(selectedLogo.id, { shadow: !selectedLogo.shadow })}
            >
              {selectedLogo.shadow ? "Shadow on" : "Add drop shadow"}
            </Button>
            <Button type="button" variant="danger" onClick={() => removeLogo(selectedLogo.id)}>
              <Trash2 />
              Remove logo
            </Button>
          </div>
        </>
      ) : null}

      {selection.type === "none" ? (
        <div className="space-y-3">
          <p className="text-sm leading-relaxed text-pretty text-muted">
            Fill the grid with stills, then stamp a logo on top. The logo sits above the collage and
            will not take a slot.
          </p>
          <Button
            type="button"
            variant="secondary"
            className="w-full"
            onClick={() => logoPicker.open()}
          >
            <Sticker />
            Add logo overlay
          </Button>
        </div>
      ) : null}

      <div className="mt-auto space-y-1 border-t border-border pt-4 text-xs text-subtle">
        <p>
          {filled} of {layout.slots} photos
          {logos.length ? ` · ${logos.length} logo${logos.length === 1 ? "" : "s"}` : ""}
        </p>
        <div className="flex flex-wrap gap-2 pt-2">
          {photos.some(Boolean) ? (
            <button
              type="button"
              className="text-muted hover:text-fg"
              onClick={() => {
                clearPhotos();
                toast("Photos cleared");
              }}
            >
              Clear photos
            </button>
          ) : null}
          {logos.length > 0 ? (
            <button
              type="button"
              className="text-muted hover:text-fg"
              onClick={() => {
                clearLogos();
                toast("Logos removed");
              }}
            >
              Clear logos
            </button>
          ) : null}
        </div>
      </div>
    </div>
  );
}

export function MobileLayoutStrip() {
  const layoutId = useCollage((s) => s.layoutId);
  const setSlotCount = useCollage((s) => s.setSlotCount);
  const setLayoutId = useCollage((s) => s.setLayoutId);
  const layout = getLayout(layoutId);
  const customLayouts = useCollage((s) => s.customLayouts);
  const hiddenLayouts = useCollage((s) => s.hiddenLayouts);
  const variants = layoutsForSlots(layout.slots, customLayouts, hiddenLayouts);

  return (
    <div className="flex items-center gap-3 overflow-x-auto border-b border-border px-3 py-2 lg:hidden">
      <div className="flex shrink-0 gap-1">
        {SLOT_COUNTS.map((n) => (
          <button
            key={n}
            type="button"
            onClick={() => setSlotCount(n)}
            className={cn(
              "size-11 rounded-md text-sm font-medium",
              layout.slots === n ? "bg-accent text-accent-fg" : "bg-surface-2 text-muted",
            )}
          >
            {n}
          </button>
        ))}
      </div>
      {variants.length > 1 ? (
        <div className="flex shrink-0 gap-1 border-l border-border pl-3">
          {variants.map((item) => (
            <LayoutThumb
              key={item.id}
              layoutId={item.id}
              selected={item.id === layoutId}
              onClick={() => setLayoutId(item.id)}
            />
          ))}
        </div>
      ) : null}
    </div>
  );
}
