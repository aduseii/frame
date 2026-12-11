// Google Drive autosave sync, shared by the user's sites (Frame, GifCollage/Splice).
//
// Sign-in is borrowed from the Instagram Studio's server at crop-rosy.vercel.app, which already holds
// the Google keys. "Connect" sends the page there once; it comes back with #drive-key=<sealed sign-in>.
// If the Studio is already connected on this device, that round trip is instant and needs no Google screen.
// The key stays on this device and is swapped for an hour-long Drive token whenever one is needed.
//
// Saves are packed into one binary file (JSON header + raw photo/GIF bytes), so nothing is base64'd.
// Uses the drive.file scope, so these sites only ever see the files they made.

export const SYNC_HUB = "https://crop-rosy.vercel.app";
const api = "https://www.googleapis.com/drive/v3";
const upload = "https://www.googleapis.com/upload/drive/v3";
const keyName = "cloud-sync:drive-key";

const read = (key: string) => {
  try { return localStorage.getItem(key) ?? undefined; } catch { return undefined; }
};
const write = (key: string, value?: string) => {
  try {
    if (value === undefined) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  } catch { /* storage off */ }
};

/** Drive sync only works from the real hosted sites (not file:// or the desktop build). */
export const syncSupported = () =>
  typeof window !== "undefined" && /^https?:$/.test(window.location.protocol);

export const syncConnected = () => Boolean(read(keyName));

/**
 * Call once when the app starts. Picks up the key after the sign-in round trip and tidies the address bar.
 * Returns "connected", "failed" or undefined when the page was not coming back from a sign-in.
 */
export function takeSignInResult(): "connected" | "failed" | undefined {
  if (typeof window === "undefined") return undefined;
  const hash = window.location.hash;
  let result: "connected" | "failed" | undefined;
  if (hash.startsWith("#drive-key=")) {
    write(keyName, decodeURIComponent(hash.slice("#drive-key=".length)));
    result = "connected";
  } else if (hash.startsWith("#drive-")) {
    result = "failed";
  }
  if (result) history.replaceState(history.state, "", window.location.pathname + window.location.search);
  return result;
}

/** Send the page to sign in. It comes back to this same page. */
export function connectSync() {
  const here = window.location.href.split("#")[0];
  window.location.href = `${SYNC_HUB}/api/drive/handoff?return=${encodeURIComponent(here)}`;
}

/** Forget the sign-in on this site only. The Studio and other sites stay connected. */
export function disconnectSync() {
  write(keyName, undefined);
  token = undefined;
  folders.clear();
}

export class SignedOutError extends Error {}

let token: { value: string; expires: number } | undefined;
async function accessToken() {
  if (token && token.expires > Date.now() + 60_000) return token.value;
  const key = read(keyName);
  if (!key) throw new SignedOutError("Google Drive is not connected on this device.");
  let response: Response;
  try {
    // text/plain keeps this a "simple" request, so the browser does not need a preflight.
    response = await fetch(`${SYNC_HUB}/api/drive/token`, {
      method: "POST", cache: "no-store", headers: { "Content-Type": "text/plain" }, body: JSON.stringify({ key }),
    });
  } catch {
    throw new Error("Couldn't reach Google Drive. Check the connection.");
  }
  if (response.status === 401 || response.status === 403) {
    write(keyName, undefined);
    throw new SignedOutError("Google Drive signed out. Tap Connect Google Drive.");
  }
  if (!response.ok) throw new Error("Google Drive sign-in is not available right now.");
  const body = (await response.json()) as { access_token: string; expires_in: number };
  token = { value: body.access_token, expires: Date.now() + body.expires_in * 1000 };
  return token.value;
}

async function call(url: string, init: RequestInit = {}, retry = true): Promise<Response> {
  const response = await fetch(url, {
    ...init, headers: { ...(init.headers as Record<string, string>), Authorization: `Bearer ${await accessToken()}` },
  });
  if (response.status === 401 && retry) {
    token = undefined;
    return call(url, init, false);
  }
  if (!response.ok) throw new Error(`Google Drive said ${response.status}`);
  return response;
}

const folders = new Map<string, string>();
async function folder(name: string) {
  const known = folders.get(name);
  if (known) return known;
  const q = encodeURIComponent(
    `name='${name.replace(/'/g, "\\'")}' and mimeType='application/vnd.google-apps.folder' and trashed=false`,
  );
  const found = (await (await call(`${api}/files?q=${q}&fields=files(id)&spaces=drive`)).json()) as { files: { id: string }[] };
  let id = found.files[0]?.id;
  if (!id) {
    const made = (await (await call(`${api}/files?fields=id`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name, mimeType: "application/vnd.google-apps.folder" }),
    })).json()) as { id: string };
    id = made.id;
  }
  folders.set(name, id);
  return id;
}

export type RemoteSave = { fileId: string; savedAt: number };

/** Find a save by its id inside a Drive folder. */
export async function findRemote(folderName: string, saveId: string): Promise<RemoteSave | undefined> {
  const parent = await folder(folderName);
  const q = encodeURIComponent(
    `'${parent}' in parents and trashed=false and appProperties has { key='syncId' and value='${saveId}' }`,
  );
  const found = (await (await call(`${api}/files?q=${q}&fields=files(id,appProperties)&orderBy=modifiedTime desc`)).json()) as {
    files: { id: string; appProperties?: { savedAt?: string } }[];
  };
  const file = found.files[0];
  return file ? { fileId: file.id, savedAt: Number(file.appProperties?.savedAt ?? 0) } : undefined;
}

/** Upload (or replace) a save. Resumable upload, so big GIF sets go up fine. */
export async function uploadRemote(
  folderName: string, saveId: string, fileName: string, data: Blob, savedAt: number, existing?: RemoteSave,
) {
  const metadata: Record<string, unknown> = {
    name: fileName, mimeType: "application/octet-stream",
    appProperties: { syncId: saveId, savedAt: String(savedAt) },
  };
  if (!existing) metadata.parents = [await folder(folderName)];
  const start = await call(
    existing ? `${upload}/files/${existing.fileId}?uploadType=resumable` : `${upload}/files?uploadType=resumable`,
    {
      method: existing ? "PATCH" : "POST",
      headers: { "Content-Type": "application/json; charset=UTF-8", "X-Upload-Content-Type": "application/octet-stream" },
      body: JSON.stringify(metadata),
    },
  );
  const session = start.headers.get("Location");
  if (!session) throw new Error("Google Drive did not accept the upload");
  const done = await fetch(session, { method: "PUT", body: data });
  if (!done.ok) throw new Error(`Google Drive said ${done.status}`);
}

export async function downloadRemote(remote: RemoteSave) {
  return (await call(`${api}/files/${remote.fileId}?alt=media`)).blob();
}

// ---- Packing: any JSON-like value with Blobs inside -> one Blob, and back. ----

type Packed = { $blob: number; type: string };
const magic = "CSYNC1";

export async function pack(value: unknown): Promise<Blob> {
  const blobs: Blob[] = [];
  const sizes: number[] = [];
  const header = JSON.stringify(value, (_key, item) => {
    if (item instanceof Blob) {
      blobs.push(item);
      sizes.push(item.size);
      return { $blob: blobs.length - 1, type: item.type } satisfies Packed;
    }
    return item;
  });
  const head = new TextEncoder().encode(JSON.stringify({ sizes, header }));
  const length = new Uint8Array(4);
  new DataView(length.buffer).setUint32(0, head.length);
  return new Blob([magic, length, head, ...blobs]);
}

export async function unpack<T>(data: Blob): Promise<T> {
  const prefix = new Uint8Array(await data.slice(0, magic.length + 4).arrayBuffer());
  if (new TextDecoder().decode(prefix.slice(0, magic.length)) !== magic) throw new Error("Not a sync file");
  const headLength = new DataView(prefix.buffer).getUint32(magic.length);
  let offset = magic.length + 4;
  const { sizes, header } = JSON.parse(await data.slice(offset, offset + headLength).text()) as { sizes: number[]; header: string };
  offset += headLength;
  const parts = sizes.map((size) => {
    const part = data.slice(offset, offset + size);
    offset += size;
    return part;
  });
  return JSON.parse(header, (_key, item) =>
    item && typeof item === "object" && typeof (item as Packed).$blob === "number"
      ? new Blob([parts[(item as Packed).$blob]], { type: (item as Packed).type })
      : item,
  ) as T;
}
