import {
  ASPECTS,
  LAYOUTS,
  MAX_PHOTOS,
  getAspect,
  getLayout,
  parseAspect,
  readCustomLayout,
} from "@/lib/layouts";
import type { Logo, Photo } from "@/store/use-collage";

const DB_NAME = "frame-collage";
const STORE = "drafts";
const KEY = "current";
const DB_VERSION = 1;
export const DRAFT_VERSION = 1;

export type DraftPhoto = {
  blob: Blob;
  naturalWidth: number;
  naturalHeight: number;
  zoom: number;
  panX: number;
  panY: number;
} | null;

export type DraftLogo = {
  id: string;
  blob: Blob;
  naturalWidth: number;
  naturalHeight: number;
  x: number;
  y: number;
  width: number;
  opacity: number;
  shadow: boolean;
  locked: boolean;
};

type SavedOptions = {
  customAspects: string[];
  customLayouts: string[];
  hiddenLayouts: string[];
};

export type Draft = {
  v: number;
  savedAt: number;
  layoutId: string;
  aspectId: string;
  gap: number;
  radius: number;
  background: string;
  photos: DraftPhoto[];
  logos: DraftLogo[];
} & Partial<SavedOptions>;

export type LiveSnapshot = {
  layoutId: string;
  aspectId: string;
  gap: number;
  radius: number;
  background: string;
  photos: (Photo | null)[];
  logos: Logo[];
} & SavedOptions;

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE)) {
        db.createObjectStore(STORE);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error("Could not open saved collage"));
  });
}

async function srcToBlob(src: string): Promise<Blob> {
  const res = await fetch(src);
  if (!res.ok) throw new Error("Could not read an image to save");
  return res.blob();
}

export async function captureDraft(state: LiveSnapshot): Promise<Draft> {
  const photos: DraftPhoto[] = [];
  for (let i = 0; i < MAX_PHOTOS; i++) {
    const photo = state.photos[i] ?? null;
    if (!photo) {
      photos.push(null);
      continue;
    }
    photos.push({
      blob: await srcToBlob(photo.src),
      naturalWidth: photo.naturalWidth,
      naturalHeight: photo.naturalHeight,
      zoom: photo.zoom,
      panX: photo.panX,
      panY: photo.panY,
    });
  }
  const logos: DraftLogo[] = [];
  for (const logo of state.logos) {
    logos.push({
      id: logo.id,
      blob: await srcToBlob(logo.src),
      naturalWidth: logo.naturalWidth,
      naturalHeight: logo.naturalHeight,
      x: logo.x,
      y: logo.y,
      width: logo.width,
      opacity: logo.opacity,
      shadow: logo.shadow,
      locked: logo.locked,
    });
  }
  return {
    v: DRAFT_VERSION,
    savedAt: Date.now(),
    layoutId: getLayout(state.layoutId).id,
    aspectId: getAspect(state.aspectId).id,
    customAspects: state.customAspects,
    customLayouts: state.customLayouts,
    hiddenLayouts: state.hiddenLayouts,
    gap: state.gap,
    radius: state.radius,
    background: state.background,
    photos,
    logos,
  };
}

export function liveFromDraft(draft: Draft): LiveSnapshot & { savedAt: number } {
  const photos = Array.from({ length: MAX_PHOTOS }, (_, i) => {
    const item = draft.photos[i];
    if (!item) return null;
    return {
      src: URL.createObjectURL(item.blob),
      naturalWidth: item.naturalWidth,
      naturalHeight: item.naturalHeight,
      zoom: item.zoom,
      panX: item.panX,
      panY: item.panY,
    } satisfies Photo;
  });
  const logos: Logo[] = draft.logos.map((logo) => ({
    id: logo.id,
    src: URL.createObjectURL(logo.blob),
    naturalWidth: logo.naturalWidth,
    naturalHeight: logo.naturalHeight,
    x: logo.x,
    y: logo.y,
    width: logo.width,
    opacity: logo.opacity,
    shadow: logo.shadow,
    locked: Boolean(logo.locked),
  }));
  return {
    layoutId: getLayout(draft.layoutId).id,
    aspectId: getAspect(draft.aspectId).id,
    customAspects: [
      ...new Set(
        (draft.customAspects ?? [])
          .map((id) => parseAspect(id)?.id)
          .filter((id): id is string => !!id && !ASPECTS.some((aspect) => aspect.id === id)),
      ),
    ],
    customLayouts: [...new Set((draft.customLayouts ?? []).filter(readCustomLayout))],
    hiddenLayouts: (draft.hiddenLayouts ?? []).filter((id) =>
      LAYOUTS.some((layout) => layout.id === id),
    ),
    gap: draft.gap,
    radius: draft.radius,
    background: draft.background,
    photos,
    logos,
    savedAt: draft.savedAt,
  };
}

export async function writeDraft(draft: Draft): Promise<void> {
  if (typeof indexedDB === "undefined") return;
  const db = await openDb();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE, "readwrite");
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error("Could not save collage"));
      tx.objectStore(STORE).put(draft, KEY);
    });
  } finally {
    db.close();
  }
}

export async function readDraft(): Promise<Draft | null> {
  if (typeof indexedDB === "undefined") return null;
  const db = await openDb();
  try {
    const value = await new Promise<unknown>((resolve, reject) => {
      const tx = db.transaction(STORE, "readonly");
      const req = tx.objectStore(STORE).get(KEY);
      req.onsuccess = () => resolve(req.result ?? null);
      req.onerror = () => reject(req.error ?? new Error("Could not load saved collage"));
    });
    if (!value || typeof value !== "object") return null;
    const draft = value as Draft;
    if (draft.v !== DRAFT_VERSION || !Array.isArray(draft.photos)) return null;
    return draft;
  } finally {
    db.close();
  }
}
