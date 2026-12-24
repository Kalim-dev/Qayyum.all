# Markaz Group OS

Multi-business executive command & operations platform (Real Estate, Bag Factory, Carpenter/CNC, Marketing CRM) with passcode + WebAuthn fingerprint access, a public marketing site with CMS, accounting, HR, inventory and reports.

- Frontend: React 19 + Vite + Tailwind (`src/`)
- Backend: Express (`server.ts`, all routes under `/api`)
- Database: a single JSON document (`data/markaz-db.json`). Local runs store it in `data/`; on Netlify it is persisted in Netlify Blobs.

## Run locally

```
npm install
npm run dev
```

Open http://localhost:3000. The first visit opens the owner passcode claim screen.

Scripts: `npm run dev` (Express + Vite middleware), `npm run build` (frontend to `dist/`), `npm start` (production server serving `dist/`), `npm run lint` (`tsc --noEmit`).

Environment variables (see `.env.example`): `SESSION_SECRET`, `OWNER_PASSCODE`, `MARKAZ_DATA_DIR`, `PORT`.

## Deploy

One path: **local → GitHub (`Kalim-dev/Qayyum.all`) → Netlify**.

- Site `markaz-group-os` (`https://markaz-group-os.netlify.app`), config in `netlify.toml`, build `npm run build`, publish `dist`.
- The API runs as one Netlify Function: `netlify/functions/api.ts` wraps the Express app (`server.ts`) with `serverless-http`; `/api/*` redirects to it.
- Because Netlify Functions have an ephemeral filesystem, the database is stored in Netlify Blobs (store `markaz`, key `markaz-db.json`). On first request the Blob is seeded from the committed `data/markaz-db.json`. Every request refreshes from the Blob and mutations are written back before the response is sent.
- Caveat: two simultaneous mutations handled by different function instances can overwrite each other (whole-database last-write-wins). Fine for single-user/demo use, not for heavy concurrent use.

Deploying from the CLI:

```
netlify deploy --build --prod
```
