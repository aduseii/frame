# Frame

Web app source from the project artifacts.

This repository is set up so Claude and Grok can collaborate on it.

Full source was extracted from Frame-source.zip in the project workspace.

Built with Grok.

## Google Drive autosave

The collage autosaves in this browser on every change, and to Google Drive when connected.

- `src/lib/cloud-sync.ts` — shared with the other sites (Frame, GifCollage/Splice). Sign-in is borrowed from the Instagram Studio server at https://crop-rosy.vercel.app (`/api/drive/handoff` and `/api/drive/token`, in the aduseii/crop repo). No Google keys live in this repo.
- Saves are one packed file (JSON header + raw image bytes) with `appProperties.syncId` and `savedAt`. Newer copy wins.
- A new site must be added to `siteOrigins` in crop's `src/lib/server/drive-auth.ts` before it can sign in.
- `src/lib/frame-cloud.ts` and `src/components/collage/cloud-button.tsx` — Frame's Drive copy (folder "Sitcom Crave Frame") and the header button.
