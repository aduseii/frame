// Frame's Google Drive copy of the current collage. See cloud-sync.ts for how sign-in works.
import { downloadRemote, findRemote, pack, unpack, uploadRemote } from "@/lib/cloud-sync";
import { DRAFT_VERSION, type Draft } from "@/lib/persist";

const folderName = "Sitcom Crave Frame";
const saveId = "frame-current";
const fileName = "Frame collage.frame";

/** Upload this draft unless Drive already has the same or a newer one. Returns true if it went up. */
export async function pushDraft(draft: Draft) {
  const remote = await findRemote(folderName, saveId);
  if (remote && remote.savedAt >= draft.savedAt) return false;
  await uploadRemote(folderName, saveId, fileName, await pack(draft), draft.savedAt, remote);
  return true;
}

/** The Drive copy, if it is newer than `localSavedAt`. */
export async function pullNewerDraft(localSavedAt: number): Promise<Draft | null> {
  const remote = await findRemote(folderName, saveId);
  if (!remote || remote.savedAt <= localSavedAt) return null;
  const draft = await unpack<Draft>(await downloadRemote(remote));
  if (draft.v !== DRAFT_VERSION || !Array.isArray(draft.photos)) return null;
  return draft;
}
