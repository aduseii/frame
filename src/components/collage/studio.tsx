import { useEffect, useState } from "react";
import { Check, Clipboard, Download, Instagram, ImagePlus, Save, Sticker } from "lucide-react";
import { Toaster, toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Hint, TooltipProvider } from "@/components/ui/tooltip";
import { Stage } from "@/components/collage/canvas";
import {
  CanvasSettings,
  Inspector,
  LeftRail,
  MobileLayoutStrip,
  SlotPicker,
} from "@/components/collage/controls";
import { HiddenFileInput, useFilePicker } from "@/components/collage/file-input";
import { exportCollage } from "@/lib/export-collage";
import { copyImageBlob, downloadBlob } from "@/lib/image";
import { getLayout } from "@/lib/layouts";
import { FrameMark } from "@/components/collage/mark";
import { CloudButton } from "@/components/collage/cloud-button";
import { syncConnected, syncSupported, takeSignInResult } from "@/lib/cloud-sync";
import { useCollage } from "@/store/use-collage";

const instagramStudio = new URL("https://crop-rosy.vercel.app/instagram#from-frame");

function transferCollage(target: Window, image: Blob): Promise<void> {
  return new Promise((resolve, reject) => {
    const id = crypto.randomUUID();
    const origin = instagramStudio.origin;
    const timer = window.setInterval(ping, 350);
    const timeout = window.setTimeout(() => finish(new Error("Instagram Studio did not receive the collage. Try again.")), 25000);

    function finish(error?: Error) {
      window.clearInterval(timer);
      window.clearTimeout(timeout);
      window.removeEventListener("message", onMessage);
      if (error) reject(error);
      else resolve();
    }

    function ping() {
      if (target.closed) finish(new Error("The Instagram Studio tab was closed."));
      else target.postMessage({ type: "frame:ping", id }, origin);
    }

    function onMessage(event: MessageEvent) {
      if (event.origin !== origin || event.source !== target || event.data?.id !== id) return;
      if (event.data.type === "instagram:ready") {
        window.clearInterval(timer);
        target.postMessage({ type: "frame:collage", id, image }, origin);
      } else if (event.data.type === "instagram:received") {
        finish();
      } else if (event.data.type === "instagram:rejected") {
        finish(new Error("Instagram Studio could not open this collage."));
      }
    }

    window.addEventListener("message", onMessage);
    ping();
  });
}

export function Studio() {
  const photosPicker = useFilePicker();
  const logoPicker = useFilePicker();
  const addPhotos = useCollage((s) => s.addPhotos);
  const addLogo = useCollage((s) => s.addLogo);
  const removeLogo = useCollage((s) => s.removeLogo);
  const setSelection = useCollage((s) => s.setSelection);
  const exporting = useCollage((s) => s.exporting);
  const setExporting = useCollage((s) => s.setExporting);
  const dirty = useCollage((s) => s.dirty);
  const saving = useCollage((s) => s.saving);
  const savedAt = useCollage((s) => s.savedAt);
  const saveDraft = useCollage((s) => s.saveDraft);
  const restoreDraft = useCollage((s) => s.restoreDraft);
  const [ready, setReady] = useState(false);
  const [canSync, setCanSync] = useState(false);
  const [copying, setCopying] = useState(false);
  const busy = exporting || copying;

  useEffect(() => {
    let cancelled = false;
    setCanSync(syncSupported());
    const signIn = takeSignInResult();
    if (signIn === "failed") toast.error("Google Drive sign-in didn't finish. Try Connect Google Drive again.");
    restoreDraft()
      .catch(() => false)
      .finally(() => {
        if (cancelled) return;
        setReady(true);
        // Pick up a newer collage saved on another device, or upload this one.
        if (syncConnected()) {
          void useCollage.getState().syncCloud().then(() => {
            if (signIn === "connected") toast("Google Drive connected. This collage now autosaves there.");
          });
        }
      });
    return () => {
      cancelled = true;
    };
  }, [restoreDraft]);

  useEffect(() => {
    function onHide() {
      const state = useCollage.getState();
      if (state.dirty) void state.saveDraft();
    }
    window.addEventListener("pagehide", onHide);
    // Coming back to the tab or Home Screen app: check Drive for a newer collage.
    let lastCheck = Date.now();
    function onVisible() {
      if (document.visibilityState !== "visible" || !syncConnected() || Date.now() - lastCheck < 20_000) return;
      lastCheck = Date.now();
      void useCollage.getState().syncCloud();
    }
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.removeEventListener("pagehide", onHide);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, []);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      const target = e.target;
      if (
        target instanceof HTMLInputElement ||
        target instanceof HTMLTextAreaElement
      ) {
        return;
      }
      if (e.key === "Escape") {
        setSelection({ type: "none" });
        return;
      }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "s") {
        e.preventDefault();
        const state = useCollage.getState();
        if (state.saving) return;
        void state
          .saveDraft()
          .then(() => toast("Collage saved in this browser"))
          .catch((err) =>
            toast.error(err instanceof Error ? err.message : "Could not save"),
          );
        return;
      }
      if (e.key === "Delete" || e.key === "Backspace") {
        const { selection, logos } = useCollage.getState();
        if (selection.type !== "logo") return;
        const logo = logos.find((item) => item.id === selection.id);
        if (!logo || logo.locked) return;
        e.preventDefault();
        removeLogo(selection.id);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [removeLogo, setSelection]);

  async function onAddPhotos(files: File[]) {
    try {
      const added = await addPhotos(files);
      if (added === 0) toast("No empty slots left — pick a larger grid");
      else toast(`Added ${added} photo${added === 1 ? "" : "s"}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not add photos");
    }
  }

  async function onAddLogo(files: File[]) {
    const file = files[0];
    if (!file) return;
    try {
      await addLogo(file);
      toast("Logo added — drag to place, then lock it");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not add logo");
    }
  }

  async function onSave() {
    if (saving) return;
    try {
      await saveDraft();
      toast("Collage saved in this browser");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not save");
    }
  }

  function snapshot() {
    const state = useCollage.getState();
    return {
      layoutId: state.layoutId,
      aspectId: state.aspectId,
      gap: state.gap,
      radius: state.radius,
      background: state.background,
      photos: state.photos,
      logos: state.logos,
    };
  }

  async function onCopy() {
    if (busy) return;
    setCopying(true);
    try {
      const blob = await exportCollage(snapshot());
      await copyImageBlob(blob);
      toast("Copied. Paste it anywhere");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not copy");
    } finally {
      setCopying(false);
    }
  }
  async function onDownload() {
    if (busy) return;
    setExporting(true);
    try {
      const state = useCollage.getState();
      const blob = await exportCollage(snapshot());
      const slots = getLayout(state.layoutId).slots;
      downloadBlob(blob, `frame-${slots}up.png`);
      toast("PNG downloaded");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Download failed");
    } finally {
      setExporting(false);
    }
  }

  async function onSendToInstagram() {
    if (busy) return;
    const target = window.open(instagramStudio.href, "_blank");
    if (!target) {
      toast.error("Allow pop-ups for Frame to open Instagram Studio.");
      return;
    }
    setExporting(true);
    try {
      await transferCollage(target, await exportCollage(snapshot()));
      toast("Collage opened in Instagram Studio");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not send this collage.");
    } finally {
      setExporting(false);
    }
  }

  const saveLabel = saving ? "Saving" : dirty || !savedAt ? "Save" : "Saved";

  return (
    <TooltipProvider>
      <div className="flex h-dvh flex-col overflow-hidden bg-bg text-fg">
        <HiddenFileInput
          inputRef={photosPicker.ref}
          multiple
          onFiles={onAddPhotos}
        />
        <HiddenFileInput inputRef={logoPicker.ref} onFiles={onAddLogo} />

        <header className="flex h-14 shrink-0 items-center gap-2 border-b border-border px-2 sm:gap-3 sm:px-5">
          <div className="flex min-w-0 flex-1 items-center gap-2.5">
            <FrameMark className="size-8" />
            <div className="min-w-0">
              <p className="sr-only font-display text-xl leading-none font-medium tracking-tight italic sm:not-sr-only">
                Frame
              </p>
              <p className="mt-0.5 hidden text-xs text-muted sm:block">
                Collage grid, logo on top
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1 sm:gap-2">
            <Hint label="Add photos to empty slots">
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="w-9 sm:w-auto sm:px-3"
                aria-label="Add photos"
                onClick={() => photosPicker.open()}
              >
                <ImagePlus />
                <span className="hidden sm:inline">Photos</span>
              </Button>
            </Hint>
            <Hint label="Stamp a logo over the collage">
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="w-9 sm:w-auto sm:px-3"
                aria-label="Add logo"
                onClick={() => logoPicker.open()}
              >
                <Sticker />
                <span className="hidden sm:inline">Logo</span>
              </Button>
            </Hint>
            <Hint label="Save this collage in your browser">
              <Button
                type="button"
                variant={dirty ? "default" : "ghost"}
                size="icon"
                className="w-9 sm:w-auto sm:px-3"
                aria-label={saveLabel}
                disabled={saving || !dirty}
                onClick={() => void onSave()}
              >
                {saveLabel === "Saved" ? <Check /> : <Save />}
                <span className="hidden sm:inline">{saveLabel}</span>
              </Button>
            </Hint>
            {canSync && <CloudButton />}
            <Hint label="Copy the collage image">
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="w-9 sm:w-auto sm:px-3"
                aria-label="Copy collage"
                disabled={busy}
                onClick={() => void onCopy()}
              >
                <Clipboard />
                <span className="hidden sm:inline">
                  {copying ? "Copying" : "Copy"}
                </span>
              </Button>
            </Hint>
            <Hint label="Send to Instagram Studio">
              <Button type="button" variant="ghost" size="icon" className="w-9 sm:w-auto sm:px-3"
                aria-label="Send to Instagram Studio" onClick={() => void onSendToInstagram()} disabled={busy || !ready}>
                <Instagram />
                <span className="hidden xl:inline">Send to Instagram Studio</span>
              </Button>
            </Hint>
            <Hint label="Download PNG">
              <Button type="button" aria-label="Download PNG" className="px-2.5 sm:px-4" onClick={onDownload} disabled={busy}>
                <Download />
                <span className="hidden sm:inline">
                  {exporting ? "Saving" : "Download"}
                </span>
                <span className="sm:hidden">{exporting ? "…" : "PNG"}</span>
              </Button>
            </Hint>
          </div>
        </header>

        <MobileLayoutStrip />

        <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
          <aside className="hidden w-64 shrink-0 overflow-y-auto border-r border-border p-5 lg:block">
            <LeftRail />
          </aside>
          <main className="flex min-h-0 min-w-0 flex-1 flex-col bg-bg">
            {ready ? (
              <Stage />
            ) : (
              <div className="flex flex-1 items-center justify-center text-sm text-muted">
                Loading saved collage…
              </div>
            )}
          </main>
          <aside className="max-h-80 shrink-0 overflow-y-auto border-t border-border p-4 lg:max-h-none lg:w-72 lg:border-t-0 lg:border-l lg:p-5">
            <div className="mb-4 border-b border-border pb-4 lg:hidden">
              <details className="group">
                <summary className="flex h-11 cursor-pointer list-none items-center justify-between text-sm font-medium [&::-webkit-details-marker]:hidden">
                  Canvas
                  <span className="text-xs font-normal text-muted">
                    Shape, layouts, gap, background
                  </span>
                </summary>
                <div className="pt-3">
                  <CanvasSettings />
                  <div className="mt-6"><SlotPicker /></div>
                </div>
              </details>
            </div>
            <Inspector />
          </aside>
        </div>
        <Toaster
          theme="dark"
          position="bottom-center"
          toastOptions={{
            style: {
              background: "var(--color-surface)",
              color: "var(--color-fg)",
              border: "1px solid var(--color-border)",
            },
          }}
        />
      </div>
    </TooltipProvider>
  );
}
