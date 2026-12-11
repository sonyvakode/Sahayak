# ARCHITECTURE.md — System Architecture & Data Design

## 1. High-Level Architecture

SahayakSHG is a full-stack TypeScript web application running as a **React 19 SPA** backed by an **Express REST API** and **SQLite (`better-sqlite3`)**, deployable either as a unified Node.js server (`server.ts`) or as a Vercel Vite SPA + Serverless Express Function (`vercel.json` + `api/index.ts`).

```text
+-------------------------------------------------------------------+
|                        Client (React 19 + Vite)                   |
|  - Welcome & 5 Full-Screen Workflows (WorkflowScreenLayout)       |
|  - Leader Portal (/leader/*) & Member Portal (/member/*)          |
|  - AuthContext + OfflineContext (localStorage queue) + i18n       |
+----------------------------------+--------------------------------+
                                   | HTTPS / fetch (Cookie + Bearer)
                                   v
+-------------------------------------------------------------------+
|               Express API Layer (server/app.ts + apiRouter)       |
|  - Node Server: server.ts (Vite dev middleware or dist/ static)   |
|  - Vercel Serverless: api/index.ts (rewritten via vercel.json)    |
+----------------+---------------------------------+----------------+
                 |                                 |
                 v                                 v
+--------------------------------+   +------------------------------+
|  Multi-Agent & Speech Services |   |  SQLite Database (schema.ts) |
|  - Orchestrator & 5 Agents     |   |  - 13 relational tables      |
|  - deterministicMath.ts        |   |  - Append-only ledger        |
|  - Gemini / Speech adapters    |   |  - Local .db or /tmp (Vercel)|
+--------------------------------+   +------------------------------+
```

---

## 2. Frontend Architecture (`src/`)

### 2.1 Routing Structure (`src/App.tsx`)
1. **Standalone Full-Viewport Workflow Screens:**
   - `/` (`WelcomePage`) — Landing & quick entry.
   - `/voice-intake` (`VoiceOrderIntakePage`) — Regional voice/sample intake + structured order creation.
   - `/work-allocation` (`WorkAllocationPage`) — Fair member split & leader approval.
   - `/order-progress` (`ProductionTrackingPage`) — Production progress ring, quality counts, and deadline risks.
   - `/payout-summary` (`PayoutSummaryPage`) — Accepted-piece payouts & group approval.
   - `/member-audio` (`MemberAudioSummaryPage`) — Member-private audio earnings playback.
   - `WorkflowScreenRoute` automatically activates the appropriate demo session (`USR-LEADER-01` or `USR-MEM-03`) when jumping directly into standalone workflow screens.
2. **Role-Protected Portals (`ProtectedRoute`):**
   - **Leader Portal:** `/leader/dashboard`, `/leader/orders`, `/leader/orders/new`, `/leader/pricing`, `/leader/allocation`, `/leader/progress`, `/leader/quality`, `/leader/consolidation`, `/leader/payouts`, `/leader/members`.
   - **Member Portal:** `/member/dashboard`, `/member/work`, `/member/progress`, `/member/earnings`, `/member/audio-summary`.
3. **Shared Utilities:** `/login`, `/settings`, `/help`.

### 2.2 State Management (`src/context/`)
- **`AuthContext.tsx`:** Manages logged-in user, group metadata, language preference, demo account switching, phone+PIN login, and `localStorage` token sync.
- **`OfflineContext.tsx`:** Tracks `navigator.onLine`, manual offline simulation mode, and `localStorage` queue of offline production updates, automatically calling `POST /api/sync/queue` on reconnect.

---

## 3. Backend Architecture (`server/` & `api/`)

### 3.1 Server Entry Points
- **`server/app.ts`:** Shared `createApiApp()` factory that initializes the database once per process, enables `trust proxy`, registers `express.json({ limit: '10mb' })`, `cookieParser()`, `/api/health`, and mounts `apiRouter` under `/api`.
- **`server.ts`:** Imports `createApiApp()`, attaches Vite middleware in development (`NODE_ENV !== 'production'`) or serves static `dist/` + SPA fallback in Node production, and listens on `PORT || 3000`.
- **`api/index.ts`:** Imports `createApiApp()` and exports `app` as default export for Vercel Serverless Functions without calling `app.listen()`.

### 3.2 Authentication & RBAC (`server/middleware/auth.ts`)
- Tokens: `base64url(payloadJSON).hmacSha256Signature` signed with `SESSION_SECRET` (`7`-day TTL).
- Verification checks both `sahayak_session` HTTP-only cookie and `Authorization: Bearer <token>` header.
- `requireAuth` rejects unauthenticated requests (`401`); `requireLeader` restricts leader endpoints (`403`); member earnings endpoints enforce `req.user.memberId === requestedMemberId`.

---

## 4. Database Schema (`server/db/schema.ts`)

13 SQLite tables (`foreign_keys = ON`, `WAL` mode with `DELETE` fallback):

| Table | Purpose | Key Relationships |
| :--- | :--- | :--- |
| `groups` | SHG profile & default language | Root tenant entity |
| `users` | Login accounts (`leader` / `member`) | `group_id -> groups(id)` |
| `members` | Worker craft skills, capacity, availability, consent | `user_id -> users(id)` |
| `products` | Product catalog & sample image paths | Referenced by `orders` |
| `orders` | Bulk orders, status lifecycle, voice transcript | `group_id -> groups(id)` |
| `pricing_records` | Material/labor/overhead/margin & unit/piece rates | `order_id -> orders(id)` |
| `work_allocations` | Suggested vs approved member piece quotas | `UNIQUE(order_id, member_id)` |
| `tasks` | Multilingual instructions (`en`, `te`, `hi`, `kn`) | `allocation_id -> work_allocations(id)` |
| `production_updates` | Logged piece counts + offline `client_offline_id` | `allocation_id -> work_allocations(id)` |
| `quality_inspections` | Inspected, accepted, and rework piece records | `allocation_id -> work_allocations(id)` |
| `payouts` | Member earnings (`accepted_pieces × rate_per_piece`) | `UNIQUE(order_id, member_id)` |
| `audio_summaries` | Generated regional audio script history | `order_id -> orders(id)` |
| `activity_ledger` | Append-only audit log of all critical actions | Actor + Entity metadata |

### Database Path Resolution
- Explicit `SQLITE_DB_PATH` takes highest priority.
- When running on serverless (`process.env.VERCEL` or `process.env.AWS_LAMBDA_FUNCTION_NAME`), defaults to `/tmp/sahayakshg.db`.
- Otherwise defaults to `./sahayakshg.db` in the working directory.
