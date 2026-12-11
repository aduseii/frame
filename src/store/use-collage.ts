import { create } from "zustand";
import { readImageFile, revokeIfBlob } from "@/lib/image";
import {
  ASPECTS,
  DEFAULT_LAYOUT_ID,
  layoutsForSlots,
  parseAspect,
  readCustomLayout,
  MAX_PHOTOS,
  getAspect,
  getLayout,
  placeLogo,
  type SLOT_COUNTS,
} from "@/lib/layouts";
import { captureDraft, liveFromDraft, readDraft, writeDraft, type Draft } from "@/lib/persist";
import { SignedOutError, syncConnected } from "@/lib/cloud-sync";
import { pullNewerDraft, pushDraft } from "@/lib/frame-cloud";

export type CloudState =
  | { status: "off" }
  | { status: "syncing" }
  | { status: "synced"; at: number }
  | { status: "error"; message: string };

export type Photo = {
  src: string;
  naturalWidth: number;
  naturalHeight: number;
  zoom: number;
  panX: number;
  panY: number;
};

export type Logo = {
  id: string;
  src: string;
  naturalWidth: number;
  naturalHeight: number;
  x: number;
  y: number;
  width: number;
  opacity: number;
  shadow: boolean;
  locked: boolean;
};

export type Selection =
  { type: "none" } | { type: "slot"; index: number } | { type: "logo"; id: string };

type SlotCount = (typeof SLOT_COUNTS)[number];

type CollageState = {
  layoutId: string;
  aspectId: string;
  customAspects: string[];
  customLayouts: string[];
  hiddenLayouts: string[];
  gap: number;
  radius: number;
  background: string;
  photos: (Photo | null)[];
  logos: Logo[];
  selection: Selection;
  exporting: boolean;
  dirty: boolean;
  saving: boolean;
  savedAt: number | null;
  /** Google Drive autosave status. */
  cloud: CloudState;
  /** Pull a newer collage from Drive (if this one has no unsaved edits), then upload this one. */
  syncCloud: () => Promise<void>;
  setCloudOff: () => void;
  setLayoutId: (id: string) => void;
  setSlotCount: (count: SlotCount) => void;
  setAspectId: (id: string) => void;
  saveAspect: (id: string) => void;
  deleteAspect: (id: string) => void;
  saveLayout: (id: string) => void;
  deleteLayout: (id: string) => void;
  setGap: (gap: number) => void;
  setRadius: (radius: number) => void;
  setBackground: (background: string) => void;
  setSelection: (selection: Selection) => void;
  setExporting: (exporting: boolean) => void;
  addPhotos: (files: File[]) => Promise<number>;
  setPhotoAt: (index: number, file: File) => Promise<void>;
  updatePhoto: (index: number, patch: Partial<Photo>) => void;
  clearPhoto: (index: number) => void;
  swapPhotos: (from: number, to: number) => void;
  addLogo: (file: File) => Promise<void>;
  updateLogo: (id: string, patch: Partial<Logo>) => void;
  setLogoLocked: (id: string, locked: boolean) => void;
  removeLogo: (id: string) => void;
  placeSelectedLogo: (corner: "tl" | "tr" | "bl" | "br" | "center") => void;
  clearPhotos: () => void;
  clearLogos: () => void;
  reset: () => void;
  saveDraft: (options?: { skipCloud?: boolean }) => Promise<void>;
  restoreDraft: () => Promise<boolean>;
};

function emptyPhotos(): (Photo | null)[] {
  return Array.from({ length: MAX_PHOTOS }, () => null);
}

async function fileToPhoto(file: File): Promise<Photo> {
  const img = await readImageFile(file);
  return {
    src: img.src,
    naturalWidth: img.naturalWidth,
    naturalHeight: img.naturalHeight,
    zoom: 1,
    panX: 0,
    panY: 0,
  };
}

function canvasSizeForPlace(aspectId: string) {
  const aspect = getAspect(aspectId);
  const w = 1000;
  const h = (1000 * aspect.h) / aspect.w;
  return { w, h };
}

function revokeAll(photos: (Photo | null)[], logos: Logo[]) {
  for (const photo of photos) {
    if (photo) revokeIfBlob(photo.src);
  }
  for (const logo of logos) revokeIfBlob(logo.src);
}

let saveTimer: number | null = null;
let cloudTimer: number | null = null;
let cloudRun: Promise<void> | null = null;

export const useCollage = create<CollageState>((set, get) => {
  function touch() {
    set({ dirty: true });
    if (typeof window === "undefined") return;
    if (saveTimer) window.clearTimeout(saveTimer);
    saveTimer = window.setTimeout(() => {
      saveTimer = null;
      void get().saveDraft();
    }, 1400);
  }

  return {
    layoutId: "4",
    aspectId: "1:1",
    customAspects: [],
    customLayouts: [],
    hiddenLayouts: [],
    gap: 16,
    radius: 0,
    background: "#ffffff",
    photos: emptyPhotos(),
    logos: [],
    selection: { type: "none" },
    exporting: false,
    dirty: false,
    saving: false,
    savedAt: null,
    cloud: { status: "off" },

    setCloudOff: () => set({ cloud: { status: "off" } }),

    syncCloud: async () => {
      if (!syncConnected()) {
        set({ cloud: { status: "off" } });
        return;
      }
      if (cloudRun) return cloudRun;
      cloudRun = (async () => {
        set({ cloud: { status: "syncing" } });
        try {
          if (get().dirty) await get().saveDraft({ skipCloud: true });
          const newer = get().dirty ? null : await pullNewerDraft(get().savedAt ?? 0);
          if (newer && !get().dirty) {
            await writeDraft(newer);
            applyDraft(newer);
          } else {
            const local = await readDraft();
            if (local) await pushDraft(local);
          }
          set({ cloud: { status: "synced", at: Date.now() } });
        } catch (err) {
          set({
            cloud: err instanceof SignedOutError
              ? { status: "off" }
              : { status: "error", message: err instanceof Error ? err.message : "Google Drive sync failed" },
          });
        } finally {
          cloudRun = null;
        }
      })();
      return cloudRun;
    },

    setLayoutId: (id) => {
      const layout = getLayout(id);
      const sel = get().selection;
      const nextSel =
        sel.type === "slot" && sel.index >= layout.slots ? ({ type: "none" } as const) : sel;
      set({ layoutId: id, selection: nextSel });
      touch();
    },

    setSlotCount: (count) => {
      const current = getLayout(get().layoutId);
      if (current.slots === count) return;
      const { customLayouts, hiddenLayouts } = get();
      const defaultId = DEFAULT_LAYOUT_ID[count];
      const variants = layoutsForSlots(count, customLayouts, hiddenLayouts);
      const next = variants.find((layout) => layout.id === defaultId) ?? variants[0];
      if (next) get().setLayoutId(next.id);
    },

    setAspectId: (id) => {
      set({ aspectId: getAspect(id).id });
      touch();
    },
    saveAspect: (id) => {
      const aspect = parseAspect(id);
      if (!aspect) return;
      const { customAspects } = get();
      if (
        !ASPECTS.some((preset) => preset.id === aspect.id) &&
        !customAspects.includes(aspect.id)
      ) {
        set({ customAspects: [...customAspects, aspect.id] });
      }
      get().setAspectId(aspect.id);
    },
    deleteAspect: (id) => {
      if (!get().customAspects.includes(id)) return;
      set((state) => ({
        customAspects: state.customAspects.filter((aspectId) => aspectId !== id),
        aspectId: state.aspectId === id ? "1:1" : state.aspectId,
      }));
      touch();
    },
    saveLayout: (id) => {
      if (!readCustomLayout(id)) return;
      if (!get().customLayouts.includes(id)) {
        set((state) => ({ customLayouts: [...state.customLayouts, id] }));
      }
      get().setLayoutId(id);
    },
    deleteLayout: (id) => {
      const { customLayouts, hiddenLayouts, layoutId } = get();
      const replacement = layoutsForSlots(getLayout(id).slots, customLayouts, hiddenLayouts).find(
        (layout) => layout.id !== id,
      );
      if (!replacement) return;
      if (customLayouts.includes(id)) {
        set({ customLayouts: customLayouts.filter((layout) => layout !== id) });
      } else {
        set({ hiddenLayouts: [...hiddenLayouts, id] });
      }
      if (layoutId === id) get().setLayoutId(replacement.id);
      else touch();
    },
    setGap: (gap) => {
      set({ gap });
      touch();
    },
    setRadius: (radius) => {
      set({ radius });
      touch();
    },
    setBackground: (background) => {
      set({ background });
      touch();
    },
    setSelection: (selection) => set({ selection }),
    setExporting: (exporting) => set({ exporting }),

    addPhotos: async (files) => {
      const images = files.filter((f) => f.type.startsWith("image/"));
      let added = 0;
      for (const file of images) {
        const { photos, layoutId } = get();
        const layout = getLayout(layoutId);
        const idx = photos.findIndex((p, i) => i < layout.slots && !p);
        if (idx === -1) break;
        const photo = await fileToPhoto(file);
        const next = [...get().photos];
        const prev = next[idx];
        if (prev) revokeIfBlob(prev.src);
        next[idx] = photo;
        set({ photos: next });
        added += 1;
      }
      if (added > 0) touch();
      return added;
    },

    setPhotoAt: async (index, file) => {
      const photo = await fileToPhoto(file);
      const next = [...get().photos];
      const prev = next[index];
      if (prev) revokeIfBlob(prev.src);
      next[index] = photo;
      set({ photos: next, selection: { type: "slot", index } });
      touch();
    },

    updatePhoto: (index, patch) => {
      const next = [...get().photos];
      const current = next[index];
      if (!current) return;
      next[index] = { ...current, ...patch };
      set({ photos: next });
      touch();
    },

    clearPhoto: (index) => {
      const next = [...get().photos];
      const prev = next[index];
      if (prev) revokeIfBlob(prev.src);
      next[index] = null;
      const sel = get().selection;
      set({
        photos: next,
        selection: sel.type === "slot" && sel.index === index ? { type: "none" } : sel,
      });
      touch();
    },

    swapPhotos: (from, to) => {
      if (from === to) return;
      const next = [...get().photos];
      if (from < 0 || to < 0 || from >= next.length || to >= next.length) return;
      const a = next[from];
      next[from] = next[to] ?? null;
      next[to] = a ?? null;
      set({ photos: next, selection: { type: "slot", index: to } });
      touch();
    },

    addLogo: async (file) => {
      const img = await readImageFile(file);
      const { w, h } = canvasSizeForPlace(get().aspectId);
      const draft = {
        width: 0.18,
        naturalWidth: img.naturalWidth,
        naturalHeight: img.naturalHeight,
      };
      const pos = placeLogo(draft, w, h, "br");
      const logo: Logo = {
        id: crypto.randomUUID(),
        src: img.src,
        naturalWidth: img.naturalWidth,
        naturalHeight: img.naturalHeight,
        x: pos.x,
        y: pos.y,
        width: draft.width,
        opacity: 1,
        shadow: false,
        locked: false,
      };
      set({
        logos: [...get().logos, logo],
        selection: { type: "logo", id: logo.id },
      });
      touch();
    },

    updateLogo: (id, patch) => {
      const current = get().logos.find((logo) => logo.id === id);
      if (!current) return;
      const nextPatch = current.locked
        ? {
            ...(patch.opacity !== undefined ? { opacity: patch.opacity } : {}),
            ...(patch.shadow !== undefined ? { shadow: patch.shadow } : {}),
            ...(patch.locked !== undefined ? { locked: patch.locked } : {}),
          }
        : patch;
      if (Object.keys(nextPatch).length === 0) return;
      set({
        logos: get().logos.map((logo) => (logo.id === id ? { ...logo, ...nextPatch } : logo)),
      });
      touch();
    },

    setLogoLocked: (id, locked) => {
      const current = get().logos.find((logo) => logo.id === id);
      if (!current || current.locked === locked) return;
      set({
        logos: get().logos.map((logo) => (logo.id === id ? { ...logo, locked } : logo)),
        dirty: true,
      });
      if (saveTimer) {
        window.clearTimeout(saveTimer);
        saveTimer = null;
      }
      void get().saveDraft();
    },

    removeLogo: (id) => {
      const logos = get().logos;
      const target = logos.find((l) => l.id === id);
      if (target) revokeIfBlob(target.src);
      const sel = get().selection;
      set({
        logos: logos.filter((l) => l.id !== id),
        selection: sel.type === "logo" && sel.id === id ? { type: "none" } : sel,
      });
      touch();
    },

    placeSelectedLogo: (corner) => {
      const sel = get().selection;
      if (sel.type !== "logo") return;
      const logo = get().logos.find((l) => l.id === sel.id);
      if (!logo || logo.locked) return;
      const { w, h } = canvasSizeForPlace(get().aspectId);
      const pos = placeLogo(logo, w, h, corner);
      get().updateLogo(logo.id, pos);
    },

    clearPhotos: () => {
      for (const photo of get().photos) {
        if (photo) revokeIfBlob(photo.src);
      }
      const sel = get().selection;
      set({
        photos: emptyPhotos(),
        selection: sel.type === "slot" ? { type: "none" } : sel,
      });
      touch();
    },

    clearLogos: () => {
      for (const logo of get().logos) revokeIfBlob(logo.src);
      const sel = get().selection;
      set({
        logos: [],
        selection: sel.type === "logo" ? { type: "none" } : sel,
      });
      touch();
    },

    reset: () => {
      get().clearPhotos();
      get().clearLogos();
      set({
        layoutId:
          layoutsForSlots(4, get().customLayouts, get().hiddenLayouts).find(
            (layout) => layout.id === "4",
          )?.id ??
          layoutsForSlots(4, get().customLayouts, get().hiddenLayouts)[0]?.id ??
          "4",
        aspectId: "1:1",
        gap: 16,
        radius: 0,
        background: "#ffffff",
        selection: { type: "none" },
      });
    },

    saveDraft: async (options) => {
      if (typeof indexedDB === "undefined") return;
      if (saveTimer) {
        window.clearTimeout(saveTimer);
        saveTimer = null;
      }
      const snapshot = get();
      set({ saving: true });
      try {
        const draft = await captureDraft(snapshot);
        await writeDraft(draft);
        set({ dirty: false, saving: false, savedAt: draft.savedAt });
        if (!options?.skipCloud && syncConnected()) scheduleCloud(draft);
      } catch (err) {
        set({ saving: false });
        throw err;
      }
    },

    restoreDraft: async () => {
      if (typeof indexedDB === "undefined") return false;
      const draft = await readDraft();
      if (!draft) return false;
      applyDraft(draft);
      return true;
    },
  };

  function scheduleCloud(draft: Draft) {
    if (cloudTimer) window.clearTimeout(cloudTimer);
    cloudTimer = window.setTimeout(() => {
      cloudTimer = null;
      if (cloudRun) {
        void cloudRun.then(() => get().syncCloud());
        return;
      }
      set({ cloud: { status: "syncing" } });
      cloudRun = pushDraft(draft)
        .then(() => set({ cloud: { status: "synced", at: Date.now() } }))
        .catch((err) => set({
          cloud: err instanceof SignedOutError
            ? { status: "off" }
            : { status: "error", message: err instanceof Error ? err.message : "Google Drive sync failed" },
        }))
        .finally(() => { cloudRun = null; });
    }, 2500);
  }

  function applyDraft(draft: Draft) {
      const live = liveFromDraft(draft);
      revokeAll(get().photos, get().logos);
      set({
        layoutId: live.layoutId,
        aspectId: live.aspectId,
        customAspects: live.customAspects,
        customLayouts: live.customLayouts,
        hiddenLayouts: live.hiddenLayouts,
        gap: live.gap,
        radius: live.radius,
        background: live.background,
        photos: live.photos,
        logos: live.logos,
        selection: { type: "none" },
        dirty: false,
        savedAt: live.savedAt,
      });
  }
});
