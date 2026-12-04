import { create } from "zustand";
import { readImageFile, revokeIfBlob } from "@/lib/image";
import {
  DEFAULT_LAYOUT_ID,
  MAX_PHOTOS,
  getAspect,
  getLayout,
  placeLogo,
  type SLOT_COUNTS,
} from "@/lib/layouts";
import {
  captureDraft,
  liveFromDraft,
  readDraft,
  writeDraft,
} from "@/lib/persist";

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
  | { type: "none" }
  | { type: "slot"; index: number }
  | { type: "logo"; id: string };

type SlotCount = (typeof SLOT_COUNTS)[number];

type CollageState = {
  layoutId: string;
  aspectId: string;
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
  setLayoutId: (id: string) => void;
  setSlotCount: (count: SlotCount) => void;
  setAspectId: (id: string) => void;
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
  saveDraft: () => Promise<void>;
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

    setLayoutId: (id) => {
      const layout = getLayout(id);
      const sel = get().selection;
      const nextSel =
        sel.type === "slot" && sel.index >= layout.slots
          ? ({ type: "none" } as const)
          : sel;
      set({ layoutId: id, selection: nextSel });
      touch();
    },

    setSlotCount: (count) => {
      const current = getLayout(get().layoutId);
      if (current.slots === count) return;
      get().setLayoutId(DEFAULT_LAYOUT_ID[count]);
    },

    setAspectId: (id) => {
      set({ aspectId: id });
      touch();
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
        selection:
          sel.type === "slot" && sel.index === index ? { type: "none" } : sel,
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
        logos: get().logos.map((logo) =>
          logo.id === id ? { ...logo, ...nextPatch } : logo,
        ),
      });
      touch();
    },

    setLogoLocked: (id, locked) => {
      const current = get().logos.find((logo) => logo.id === id);
      if (!current || current.locked === locked) return;
      set({
        logos: get().logos.map((logo) =>
          logo.id === id ? { ...logo, locked } : logo,
        ),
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
        layoutId: "4",
        aspectId: "1:1",
        gap: 16,
        radius: 0,
        background: "#ffffff",
        selection: { type: "none" },
      });
    },

    saveDraft: async () => {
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
      } catch (err) {
        set({ saving: false });
        throw err;
      }
    },

    restoreDraft: async () => {
      if (typeof indexedDB === "undefined") return false;
      const draft = await readDraft();
      if (!draft) return false;
      const live = liveFromDraft(draft);
      revokeAll(get().photos, get().logos);
      set({
        layoutId: live.layoutId,
        aspectId: live.aspectId,
        gap: live.gap,
        radius: live.radius,
        background: live.background,
        photos: live.photos,
        logos: live.logos,
        selection: { type: "none" },
        dirty: false,
        savedAt: live.savedAt,
      });
      return true;
    },
  };
});
