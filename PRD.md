# Product Requirements Document (PRD): SahayakSHG

**Product Name:** SahayakSHG  
**Tagline:** A Voice-First AI Assistant That Helps Self-Help Groups Price, Deliver, and Pay Fairly  
**Version:** 1.0  
**Last Updated:** 2026-12-08  

---

## 1. Executive Summary & Problem Statement

### 1.1 Background
Indian women's Self-Help Groups (SHGs) regularly fulfill bulk B2B and community orders (such as stitched cotton bags and handwoven jute pouches). Today, SHG leaders coordinate these orders manually across paper notebooks, verbal instructions, and WhatsApp messages. This causes five recurring operational failures:
1. **Underpricing & Margin Loss:** Informal estimates omit labor hours, overheads, or fair per-piece rates.
2. **Unfair Work Allocation:** Work is assigned ad hoc without visibility into member capacity, skills, availability, or recent workload.
3. **Late Deliveries & Hidden Bottlenecks:** Leaders lack real-time visibility into unit completion vs. delivery deadlines.
4. **Quality & Rework Disputes:** Completed counts are conflated with quality-accepted counts, triggering conflict at payout time.
5. **Opaque Member Payouts:** Members—many with low digital or English literacy—cannot verify how their earnings were calculated.

### 1.2 Product Vision
**SahayakSHG** is a mobile-first, voice-first, multi-agent full-stack web application built for SHG leaders and members. It enables regional-language voice intake, deterministic price calculation, fair work distribution, quality-aware production tracking, offline progress syncing, and personal regional-language audio payout summaries.

---

## 2. Target Users & Personas

| Role | Persona Example | Primary Goals | Key Constraints |
| :--- | :--- | :--- | :--- |
| **SHG Leader** (`leader`) | Kavitha Rao (Saraswati Mahila SHG) | Record bulk orders by voice, verify fair pricing, balance team workload, inspect quality, approve group payouts. | Manages multiple members on mid-range smartphones; needs quick, visual, error-proof workflows. |
| **SHG Member** (`member`) | Anjali Devi, Lakshmi N., Meena Kumari, Rani Bai | View assigned piece counts, hear instructions and earnings in native language, report completed pieces (even offline). | Limited digital/English literacy; relies on Telugu, Hindi, Kannada, large tap targets (>=44px), and audio playback. |

---

## 3. Core Architecture & Design Principles

1. **AI Assists, Math Decides (Strict Separation):**
   - Generative AI extracts structured fields from unstructured voice transcripts and generates human-friendly explanations and regional scripts.
   - **All financial numbers, unit costs, piece rates, completion percentages, fairness scores, and payouts (`accepted_pieces × rate_per_piece`) are computed deterministically** in `server/services/deterministicMath.ts`—never hallucinated by an LLM.
2. **Human-in-the-Loop Approvals:**
   - AI proposes pricing, allocations, and redistributions; SHG leaders explicitly review, edit, and approve them.
3. **Strict Member Privacy (RBAC):**
   - Leaders oversee group progress and totals.
   - Members can only access their own tasks, progress, and personal earnings/audio (`403 Forbidden` on cross-member earnings requests).
4. **Low-Literacy & Low-Connectivity Ready:**
   - Supports **English (`en`)**, **Telugu (`te`)**, **Hindi (`hi`)**, and **Kannada (`kn`)**.
   - Offline production update queue stored in `localStorage` with sync state tracking (`Saved Locally`, `Pending Sync`, `Synchronized`).
5. **Graceful Demo Fallbacks:**
   - Uses Google Gemini (`@google/genai`) when `GEMINI_API_KEY` is configured, and falls back deterministically when offline or unconfigured so every workflow remains testable.

---

## 4. Functional Requirements

### 4.1 Five Core Standalone Workflow Screens
Each core workflow screen renders full-viewport with persistent desktop sidebar + mobile bottom navigation (`WorkflowScreenLayout`):

1. **Welcome & Home (`/`)**
   - Introduces SahayakSHG, language switcher (`en`, `te`, `hi`, `kn`), "Get Started" (`/voice-intake`), "Explore Demo", "Sign In", and 4 core capability cards.
2. **Voice Order Intake (`/voice-intake`)**
   - Circular microphone recorder (`MediaRecorder` -> `/api/speech/transcribe`) plus sample voice prompts in Telugu, Hindi, Kannada, and English.
   - Structured extraction (`/api/agents/intake/extract`) into `productName`, `buyerName`, `quantity`, `deadlineDays`, and confidence score.
   - Editable confirmation form creating the order (`POST /api/orders`) and generating deterministic pricing preview.
3. **Work Allocation (`/work-allocation`)**
   - Displays order summary (e.g., `ORD-2026-0012`: `500 Cotton Bags`, `125` each across 4 members).
   - AI-assisted fairness scoring (`/api/agents/allocation/suggest`) balancing daily capacity, skills, past workload, and availability.
   - Leader controls to **Edit Allocation**, **Reset Allocation**, and **Approve Allocation** (`POST /api/allocation/approve`), automatically generating localized tasks (`en`, `te`, `hi`, `kn`).
4. **Order Progress & Quality (`/order-progress`)**
   - Circular SVG progress ring (`CircularProgress`) showing completion percentage (`380 / 500 = 76%`, `120 pending`).
   - Separates **Production Completed** from **Quality Inspection** (`360 accepted`, `20 needs rework`) with per-member controls (`POST /api/orders/:orderId/production/update`, `POST /api/orders/:orderId/quality/set-member`, `POST /api/quality/inspect`).
   - Identifies behind-schedule members and recommends leader-approved redistribution (`POST /api/consolidation/redistribute`).
5. **Payout Summary (`/payout-summary`)**
   - Displays group payout ledger calculated strictly from quality-accepted pieces × worker piece rate (`₹25/piece`; e.g., `360 × ₹25 = ₹9,000`).
   - Breakdown modal ("Review Payout") and immutable **Approve Group Payout** action (`POST /api/leader/payouts/approve`) recording audit ledger entries.
6. **Member Audio Playback (`/member-audio`)**
   - Private member earnings view (e.g., Meena Kumari: `85` accepted × `₹25` = `₹2,125`).
   - Generates regional spoken summary (`POST /api/member/audio-summary`) using Gemini TTS (WAV) with browser Web Speech Synthesis and readable script fallback.
   - Includes **Play**, **Pause**, **Replay**, progress scrubber, and language selector (`te`, `hi`, `kn`, `en`).

### 4.2 Leader & Member Portal Routes
- **Leader Portal (`/leader/*`):**
  - `/leader/dashboard` — Overview KPIs, active orders, and alerts.
  - `/leader/orders` & `/leader/orders/new` — Order list and intake.
  - `/leader/pricing` — Material, labor, overhead, margin inputs, deterministic breakdown, and approval.
  - `/leader/allocation`, `/leader/progress`, `/leader/quality`, `/leader/consolidation`, `/leader/payouts` — Full operational stages.
  - `/leader/members` — Add/update SHG member profiles, skills, daily capacities, and availability.
- **Member Portal (`/member/*`):**
  - `/member/dashboard`, `/member/work`, `/member/progress`, `/member/earnings`, `/member/audio-summary` — Role-scoped task instructions, tap/voice progress logging with offline queue, and personal payout history.
- **Shared Pages:**
  - `/login` — Demo role quick-login & Phone + PIN login (default demo PIN `1234`).
  - `/settings` — Language preferences, data consent toggle, offline simulation toggle, and queued sync controls.
  - `/help` — Step-by-step usage guide and audit ledger transparency overview.

---

## 5. Multi-Agent System Specification (`server/agents/`)

| Agent | Module | Responsibilities | AI vs. Deterministic |
| :--- | :--- | :--- | :--- |
| **Intake Agent** | `intakeAgent.ts` | Parse regional transcript into product, quantity, deadline, and buyer. | Gemini structured JSON + regex/number fallback parser. |
| **Pricing Agent** | `pricingAgent.ts` | Compute production cost, margin, selling price, unit price, and worker piece rate. | **Deterministic** (`deterministicMath.ts`) + Gemini explanation. |
| **Allocation Agent** | `allocationAgent.ts` | Split order quantities across eligible members fairly. | **Deterministic** capacity/workload scoring + Gemini rationale. |
| **Tracking & Quality Agent** | `trackingQualityAgent.ts` | Calculate completion %, delivery risk, quality acceptance, and redistribution suggestions. | **Deterministic** pace math + leader-approved suggestions. |
| **Payout Agent** | `payoutAgent.ts` | Compute per-member and group earnings; generate regional audio script/audio. | **Deterministic** payout math (`accepted × rate`) + Gemini TTS. |

---

## 6. Data Model (`server/db/schema.ts`)

Relational SQLite schema (`better-sqlite3`, auto-seeded with flagship demo order `ORD-2026-0012`) structured for PostgreSQL portability:
- `groups` — SHG identity, location, default language.
- `users` — Accounts (`leader` / `member`), phone, salted SHA-256 PIN hash, language.
- `members` — Skills, daily capacity, past workload, availability, consent flag.
- `products` — Catalog items (`Cotton Bags`, `Handwoven Jute Pouches`), labor standards, sample images.
- `orders` — Bulk order metadata, status workflow, transcript, confidence.
- `pricing_records` — Deterministic cost/price breakdown and approval timestamps.
- `work_allocations` — Suggested vs. approved quantities per member.
- `tasks` — Localized step-by-step instructions (`en`, `te`, `hi`, `kn`).
- `production_updates` — Tap/voice/leader completion logs + offline idempotency key (`client_offline_id`).
- `quality_inspections` — Inspected, accepted, rework quantities and notes.
- `payouts` — Per-member accepted pieces, rate, gross earnings, group approval & transfer statuses.
- `audio_summaries` — Persisted regional payout audio scripts.
- `activity_ledger` — Append-only audit trail for every critical mutation.

---

## 7. Security, Privacy & Authentication (`server/middleware/auth.ts`)

- **Session Auth:** HMAC-SHA256 signed tokens stored in `httpOnly` proxy-aware cookies (`sameSite: 'none'; secure: true` on HTTPS, `'lax'` on local HTTP) and `Authorization: Bearer` headers.
- **Role Guards:** `requireAuth` and `requireLeader` enforce role isolation across API endpoints.
- **Data Consent & Auditability:** Members can toggle data-sharing consent in `/settings`; changes write to `activity_ledger`.

---

## 8. Non-Functional Requirements & Deployment

- **Responsive UI:** Fully usable from `320px` mobile viewports up to `1440px+` desktop viewports with `overflow-x: clip`, minimum `44px` tap targets, and accessible contrast (`#075B62` Deep Teal on `#FFF8EF` Warm Cream).
- **Pre-Seeded Demo Scenario (`ORD-2026-0012`):**
  - Order: `500` Cotton Bags, `20`-day deadline.
  - Split: `125` each across 4 members.
  - Completed: `380` (`76%`, `120` pending) · Quality: `360` accepted, `20` rework.
  - Payouts (`₹25/piece`): Anjali (`₹2,375`), Lakshmi (`₹2,250`), Meena (`₹2,125`), Rani (`₹2,250`) = **`₹9,000` Total**.
- **Hosting Modes:**
  - **Node / Container (`server.ts`):** Runs Express + Vite dev middleware (`npm run dev`) or Express + static `dist/` (`NODE_ENV=production npm start`) on port `3000`.
  - **Vercel Serverless (`vercel.json` + `api/index.ts`):** Builds SPA to `dist/`, routes `/api/*` to serverless Express handler `api/index.ts`, rewrites client routes to `index.html`, and uses `/tmp/sahayakshg.db` automatically when `VERCEL` env is present.
