# SKILLS.md — Project Capabilities & SHG Domain Skill Matrix

This document defines both:
1. **System & Engineering Skills** implemented across the SahayakSHG full-stack application.
2. **SHG Member Craft & Workforce Skills** stored in the database and used by the Allocation Agent.

---

## 1. System & Technical Capabilities

### 1.1 Voice-First Multilingual Speech Processing
- **Supported Languages:** English (`en`), Telugu (`te`), Hindi (`hi`), Kannada (`kn`).
- **Voice Capture:** Browser `MediaRecorder` audio capture (`WebM`/`Opus`) encoded to Base64 and sent to `POST /api/speech/transcribe`.
- **Voice Output:** Server-side PCM-to-WAV synthesis via Gemini TTS (`POST /api/member/audio-summary`) with instant Web Speech Synthesis (`window.speechSynthesis`) and readable script fallback.
- **Files:** `server/services/speechInterface.ts`, `src/pages/leader/VoiceOrderIntakePage.tsx`, `src/pages/member/MemberAudioSummaryPage.tsx`.

### 1.2 Low-Literacy Accessible UI & Mobile-First Design
- **Visual System:** Warm Cream (`#FFF8EF`), Soft Card Cream (`#FFFCF7`), Deep Teal (`#075B62` / `#124D52`), Soft Lavender (`#E9E3F5` / `#8274A8`), Mint Success (`#DCEFE3`), Amber Rework (`#F2A15A`).
- **Accessibility Standards:**
  - Minimum `44px` interactive touch targets on buttons, controls, and navigation items.
  - Circular microphone button, circular SVG progress gauge (`CircularProgress.tsx`), plain-language labels, and native-language selectors (`src/i18n/translations.ts`).
  - Independent full-viewport workflow screens (`/voice-intake`, `/work-allocation`, `/order-progress`, `/payout-summary`, `/member-audio`) accessible via desktop sidebar, mobile slide-over drawer, and bottom tab bar (`WorkflowScreenLayout.tsx`).

### 1.3 Deterministic Financial & Operations Math
- **Core Rule:** Zero generative arithmetic. All prices, labor piece rates, completion rates, risk flags, and payout sums run deterministically in `server/services/deterministicMath.ts`.
- **Key Guarantees:**
  - Allocation totals always sum strictly to `order.quantity`.
  - Quality-accepted counts are strictly separated from completed counts (`accepted + rework <= inspected <= completed`).
  - Payouts pay strictly for `accepted_pieces × worker_rate_per_piece`.

### 1.4 Role-Based Access Control (RBAC) & Member Privacy
- **Authentication:** Salted SHA-256 PIN verification (`server/db/schema.ts`), HMAC-SHA256 signed session tokens (`server/middleware/auth.ts`), `httpOnly` proxy-aware cookies, plus `Authorization: Bearer` header support (`src/lib/api.ts`).
- **Privacy Enforcement:**
  - Leader routes protected by `requireLeader`.
  - `GET /api/members/:memberId/earnings` and `POST /api/member/audio-summary` enforce strict `req.user.memberId === memberId` checks for members (returning `403 Forbidden` on cross-member queries).
- **Immutable Auditability:** Append-only `activity_ledger` table records order creation, pricing approval, allocation approval, production syncs, quality decisions, consent updates, and payout approvals.

### 1.5 Offline Production Queueing & Idempotent Sync
- **Client Queue (`src/context/OfflineContext.tsx`):** Persists member progress logs in `localStorage` when offline or when "Simulate Offline Mode" is enabled in `/settings`.
- **Idempotent Sync (`POST /api/sync/queue`):** Uses `client_offline_id` (`UNIQUE` column in `production_updates`) so retried syncs never double-count pieces.
- **Sync States:** `saved_locally` → `pending_sync` → `synced`.

### 1.6 Hybrid Node + Vercel Serverless Deployment
- **Node / Container Mode (`server.ts`):** Serves Express API + Vite dev middleware (`npm run dev`) or static `dist/` (`npm start`) on port `3000`.
- **Vercel Serverless Mode (`api/index.ts`, `vercel.json`):** Bundles `dist/` static SPA, routes `/api/*` to Express serverless handler, rewrites React Router paths to `index.html`, and selects `/tmp/sahayakshg.db` automatically when `VERCEL` env is present.

---

## 2. SHG Member Workforce Skill Matrix (Database Seed)

The `members` table stores each member's craft skills, daily capacity, past workload, and availability. `computeFairAllocation()` scores members by matching order product keywords (e.g., `"Cotton"`, `"Bags"`, `"Jute"`, `"Pouches"`) against each member's `skills` string (`+15%` weight per matched keyword).

| Member ID | User ID | Name | Preferred Language | Daily Capacity | Seeded Past Workload | Craft Skills |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `MEM-01` | `USR-MEM-01` | **Anjali Devi** | Telugu (`te`) | 15 pcs/day | 420 pcs | `Cotton stitching, Handle reinforcement, Quality finishing` |
| `MEM-02` | `USR-MEM-02` | **Lakshmi N.** | Kannada (`kn`) | 14 pcs/day | 390 pcs | `Cotton stitching, Overlock seam, Jute weaving` |
| `MEM-03` | `USR-MEM-03` | **Meena Kumari** | Hindi (`hi`) | 13 pcs/day | 350 pcs | `Cotton cutting, Pouch drawstring, Straight stitch` |
| `MEM-04` | `USR-MEM-04` | **Rani Bai** | Telugu (`te`) | 14 pcs/day | 405 pcs | `Cotton stitching, Block print prep, Packaging` |

Leaders can add new members (`POST /api/leader/members`) or update skills, capacity, and availability (`PATCH /api/leader/members/:memberId`) via `/leader/members`.

---

## 3. Codebase Conventions & Engineering Rules
- **Language & Tooling:** TypeScript (`tsc --noEmit`), React 19 functional components + hooks, Tailwind CSS v4 (`@import "tailwindcss";` in `src/index.css`).
- **Asset Bundling:** Static member avatars are imported as ES modules (`src/lib/memberAvatars.ts`) so Vite hashes them into `dist/assets/`. Product & QC sample photos are served from `public/images/` into `dist/images/`.
- **Error Handling:** All API calls go through `apiFetch()` (`src/lib/api.ts`) with clear user-facing messages and `401`/`403` handling.
