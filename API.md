# API.md — SahayakSHG REST API Reference

Base URL: `/api`  
Authentication: HTTP-only cookie `sahayak_session` and/or `Authorization: Bearer <token>`.

---

## 1. Health & System

| Method | Endpoint | Auth | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/health` | Public | Returns `{ status: 'ok', service: 'SahayakSHG API' }`. |
| `GET` | `/api/system/status` | Auth | Returns orchestrator mode, Gemini/speech configuration status, and all 5 agent descriptors. |
| `PATCH` | `/api/settings/preferences` | Auth | Updates `preferredLanguage` (`en`, `te`, `hi`, `kn`) and/or member `consentGiven` (writes to `activity_ledger`). |
| `GET` | `/api/ledger` | Auth | Leaders receive latest 60 group ledger entries; members receive up to 30 personal entries. |

---

## 2. Authentication

| Method | Endpoint | Auth | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/auth/demo-accounts` | Public | Lists seeded demo leader & member accounts plus `demoPinHint` (`1234`). |
| `POST` | `/api/auth/login` | Public | Logs in via `{ userId }` (demo) or `{ phone, pin }`. Sets `sahayak_session` cookie and returns `{ token, user }`. |
| `POST` | `/api/auth/logout` | Public | Clears `sahayak_session` cookie. |
| `GET` | `/api/auth/me` | Auth | Returns authenticated `{ user, group }`. |

---

## 3. Leader Dashboard, Members & Orders

| Method | Endpoint | Auth | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/leader/dashboard` | Leader | Aggregated group orders, summary metrics, active alerts, and ledger feed. |
| `GET` | `/api/leader/members` | Leader | Lists all SHG members with skills, capacity, workload, availability, and consent. |
| `POST` | `/api/leader/members` | Leader | Creates a new SHG member user + profile (returns `201`). |
| `PATCH` | `/api/leader/members/:memberId` | Leader | Updates member `skills`, `dailyCapacity`, `availability`, or `preferredLanguage`. |
| `GET` | `/api/orders` | Leader | Lists all group orders with pricing/completion summaries. |
| `GET` | `/api/orders/:orderId` | Leader | Detailed order view including pricing, allocations, and inspections. |
| `POST` | `/api/orders` | Leader | Creates a new bulk order (`productName`, `quantity`, `deadlineDays`, `buyerName`, transcript) + initial proposed pricing. |

---

## 4. Speech & AI Agent Workflows

| Method | Endpoint | Auth | Description |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/speech/transcribe` | Auth | Transcribes Base64 audio (`audioBase64`, `mimeType`, `language`) via Gemini Transcribe or fallback. |
| `POST` | `/api/agents/intake/extract` | Leader | Runs `runIntakeAgent()` on `{ transcript, language }` -> returns structured draft fields & confidence. |
| `POST` | `/api/agents/pricing/calculate` | Leader | Runs `runPricingAgent()` -> returns deterministic cost/price breakdown + AI fairness explanation. |
| `POST` | `/api/pricing/approve` | Leader | Saves and approves `pricing_records` for `orderId` and advances order status. |
| `POST` | `/api/agents/allocation/suggest` | Leader | Runs `runAllocationAgent()` -> returns fair member quantity recommendations + rationale. |
| `POST` | `/api/allocation/approve` | Leader | Saves approved `work_allocations`, creates localized `tasks` (`en`, `te`, `hi`, `kn`), and updates status. |

---

## 5. Production Tracking, Quality & Redistribution

| Method | Endpoint | Auth | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/orders/:orderId/tracking` | Leader | Returns `runTrackingQualityAgent()` metrics, member progress table, risk flags, and redistribution proposals. |
| `POST` | `/api/orders/:orderId/production/update` | Leader | Records or sets a member's completed piece count (`leader_entry`). |
| `POST` | `/api/orders/:orderId/quality/set-member` | Leader | Sets a member's `acceptedQty` and `reworkQty`, and recalculates pending payout rows deterministically. |
| `POST` | `/api/quality/inspect` | Leader | Logs quality inspection batch (`inspectedQty`, `acceptedQty`, `reworkQty`, `notes`) and updates payouts. |
| `POST` | `/api/consolidation/redistribute` | Leader | Transfers `transferQty` pending pieces from one member's allocation to another (`activity_ledger` logged). |

---

## 6. Payouts & Member Portal (Privacy-Scoped)

| Method | Endpoint | Auth | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/leader/payouts` | Leader | Lists per-order and per-member deterministic payout records and group totals. |
| `POST` | `/api/leader/payouts/approve` | Leader | Approves group payouts for `orderId` (`approval_status = 'approved_by_group'`). |
| `GET` | `/api/member/dashboard` | Auth | Returns the logged-in member's profile, assigned tasks, production updates, quality counts, and payouts. |
| `GET` | `/api/members/:memberId/earnings` | Auth | Returns earnings for `memberId`. **Members requesting any other `memberId` receive `403 Forbidden`.** |
| `POST` | `/api/member/progress` | Auth | Logs member piece progress (`tap` or `voice`) with optional `clientOfflineId` for idempotency. |
| `POST` | `/api/sync/queue` | Auth | Batch-syncs offline queued progress updates idempotently by `clientOfflineId`. |
| `POST` | `/api/member/audio-summary` | Auth | Generates regional audio script & WAV audio (`audioBase64`) for the requested `orderId` + `language`. |
| `GET` | `/api/member/audio-preview` | Auth | Returns a short localized audio script preview (`scriptText`, `language`) for settings/playback checks. |
