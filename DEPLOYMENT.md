# DEPLOYMENT.md — Local Setup & Production Deployment Guide

## 1. Environment Variables (`.env.example`)

| Variable | Required? | Purpose |
| :--- | :--- | :--- |
| `GEMINI_API_KEY` | Optional (Demo works without) | Enables live Gemini structured intake extraction, pricing/allocation explanations, transcription, and TTS WAV audio. |
| `SESSION_SECRET` | Recommended in Prod | HMAC-SHA256 secret signing session cookies & Bearer tokens. |
| `SQLITE_DB_PATH` | Optional | Custom filesystem path for SQLite `.db` file (defaults to `./sahayakshg.db` locally or `/tmp/sahayakshg.db` in serverless). |
| `PORT` | Optional | HTTP server port for `server.ts` (defaults to `3000`). |
| `BHASHINI_API_KEY` / `OPENAI_WHISPER_API_KEY` / `LYZR_API_KEY` | Optional | Adapter keys for external speech and Lyzr orchestration hooks. |

---

## 2. Local Development

```bash
npm install
cp .env.example .env
npm run dev
```

- Runs Express REST API + Vite SPA together on `http://localhost:3000`.
- First boot automatically creates tables and seeds `ORD-2026-0012` (`500 Cotton Bags`), `ORD-2026-0013`, `ORD-2026-0011`, Leader (`Kavitha Rao`), and 4 Members (`Anjali Devi`, `Lakshmi N.`, `Meena Kumari`, `Rani Bai`) with demo PIN `1234`.

### Verification Commands
```bash
npm run lint    # TypeScript check (tsc --noEmit)
npm run build   # Vite production bundle into dist/
```

---

## 3. Deploying to Vercel (`vercel.json` + `api/index.ts`)

The repository includes pre-configured Vercel support:
- **`vercel.json`:**
  - Builds Vite frontend into `dist/`.
  - Routes `/api/(.*)` to Express serverless handler `/api/index.ts` (with `server/**` bundled via `includeFiles`).
  - Rewrites all React Router client routes (`/((?!api/|assets/|images/).*)`) to `/index.html` so direct page loads and refreshes never return `404 NOT_FOUND`.
- **`api/index.ts`:** Exports `createApiApp()` without binding a TCP port.
- **`.vercelignore`:** Excludes local `sahayakshg.db*` files and temporary upload folders.

### Steps to Deploy on Vercel
1. Push the repository to GitHub/GitLab/Bitbucket (or run `vercel --prod` via Vercel CLI).
2. In Vercel Project Settings → **Environment Variables**, set:
   - `GEMINI_API_KEY`
   - `SESSION_SECRET`
3. Deploy. Check `/api/health` (`{"status":"ok","service":"SahayakSHG API"}`) and `/voice-intake`, `/work-allocation`, `/order-progress`, `/payout-summary`, `/member-audio`.

> **Serverless Persistence Note:** On Vercel, SQLite initializes automatically in `/tmp/sahayakshg.db`. Data persists within warm serverless instances for demonstration, and resets on cold starts. For durable multi-user production persistence across cold starts, migrate to a hosted database (`DATABASE_URL` / PostgreSQL) or deploy `server.ts` on a persistent volume.

---

## 4. Deploying on Node.js / Cloud Run / Docker

```bash
npm install
npm run build
NODE_ENV=production PORT=3000 npm start
```

- Uses `server.ts` (`node server.ts` on Node 22+ or `tsx server.ts`).
- Serves `dist/` static assets directly and handles SPA client routing fallback (`app.get('*')`).
- Mount a persistent disk volume and set `SQLITE_DB_PATH=/data/sahayakshg.db` for persistent storage.
