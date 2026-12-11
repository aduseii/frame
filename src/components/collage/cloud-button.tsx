import { useEffect, useRef, useState } from "react";
import { Cloud, CloudAlert, CloudOff, LoaderCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { connectSync, disconnectSync, syncConnected } from "@/lib/cloud-sync";
import { useCollage } from "@/store/use-collage";

const time = (at: number) => new Date(at).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });

/** Header button for Google Drive autosave: connect, see status, sync now, disconnect. */
export function CloudButton() {
  const cloud = useCollage((s) => s.cloud);
  const syncCloud = useCollage((s) => s.syncCloud);
  const setCloudOff = useCollage((s) => s.setCloudOff);
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const connected = cloud.status !== "off" || syncConnected();

  useEffect(() => {
    if (!open) return;
    const close = (event: PointerEvent) => {
      if (!box.current?.contains(event.target as Node)) setOpen(false);
    };
    window.addEventListener("pointerdown", close);
    return () => window.removeEventListener("pointerdown", close);
  }, [open]);

  const Icon = !connected ? CloudOff : cloud.status === "syncing" ? LoaderCircle : cloud.status === "error" ? CloudAlert : Cloud;
  const short = !connected ? "Drive" : cloud.status === "syncing" ? "Syncing" : cloud.status === "error" ? "Sync off" : "Synced";
  const detail = !connected
    ? "Autosave this collage to your Google Drive and pick it up on any device."
    : cloud.status === "syncing" ? "Saving to Google Drive…"
    : cloud.status === "error" ? cloud.message
    : cloud.status === "synced" ? `Saved to Google Drive at ${time(cloud.at)}. Every change uploads a few seconds after you stop editing.`
    : "Connected to Google Drive.";

  return (
    <div ref={box} className="relative">
      <Button type="button" variant="ghost" size="icon" className="w-9 sm:w-auto sm:px-3"
        aria-label={`Google Drive sync: ${short}`} aria-expanded={open} onClick={() => setOpen((v) => !v)}>
        <Icon className={cloud.status === "syncing" ? "animate-spin" : cloud.status === "error" ? "text-red-400" : undefined} />
        <span className="hidden sm:inline">{short}</span>
      </Button>
      {open && (
        <div role="dialog" aria-label="Google Drive sync"
          className="fixed inset-x-3 top-14 z-50 rounded-xl sm:absolute sm:inset-x-auto sm:right-0 sm:top-11 sm:w-72 border border-border bg-surface p-4 text-sm shadow-xl">
          <p className="font-medium">Google Drive autosave</p>
          <p role="status" className="mt-1 text-xs leading-relaxed text-muted">{detail}</p>
          <div className="mt-3 flex gap-2">
            {!connected ? (
              <Button type="button" size="sm" onClick={() => connectSync()}>Connect Google Drive</Button>
            ) : (
              <>
                <Button type="button" size="sm" disabled={cloud.status === "syncing"} onClick={() => void syncCloud()}>Sync now</Button>
                <Button type="button" size="sm" variant="ghost" onClick={() => { disconnectSync(); setCloudOff(); setOpen(false); }}>
                  Disconnect
                </Button>
              </>
            )}
          </div>
          <p className="mt-3 text-[11px] leading-relaxed text-muted">
            Uses the same Google sign-in as your Instagram Studio. Saves go to a “Sitcom Crave Frame” folder.
          </p>
        </div>
      )}
    </div>
  );
}
