# AGENTS.md — SahayakSHG Multi-Agent System & Engineering Guide

## 1. Philosophy: AI Assists, Math Decides
SahayakSHG uses a **5-agent modular architecture** designed for Indian women's Self-Help Groups (SHGs). Every agent enforces a strict separation between **AI/LLM reasoning** and **deterministic computation**, paired with **human-in-the-loop authority**:

1. **Zero LLM Arithmetic:** LLMs must **never** calculate, round, or modify financial totals, selling prices, piece rates, completion percentages, fairness weights, or member payouts. All math runs exclusively in TypeScript inside `server/services/deterministicMath.ts`.
2. **Human Authority Boundary:** Agents only propose drafts, explanations, and recommendations. SHG Leaders review, edit, and approve orders, prices, allocations, quality acceptance, redistributions, and group payouts.
3. **Graceful Offline / Demo Fallbacks:** Every agent must work cleanly even when `GEMINI_API_KEY` is unset or unreachable, returning deterministic rule-based summaries or regex-based extraction without breaking any user workflow.

---

## 2. Orchestrator (`server/agents/orchestrator.ts`)

- **Registry:** Exports `SAHAYAK_AGENTS: AgentDescriptor[]` describing all 5 agents, their responsibilities, human authority boundaries, deterministic components, and AI components.
- **Runtime Status (`getOrchestratorStatus()`):** Exposed via `GET /api/system/status`. Reports:
  - `orchestrationMode`: `'lyzr-connected'` when `LYZR_API_KEY` is configured, else `'modular-local-orchestrator'`.
  - `geminiConfigured`: Whether `GEMINI_API_KEY` is set.
  - `speech`: Active STT/TTS provider availability (`getSpeechProviderStatus()`).
  - `agents`: Descriptor metadata for all 5 agents.

---

## 3. Agent Specifications

### 3.1 Intake Agent (`server/agents/intakeAgent.ts`)
- **Purpose:** Converts regional-language voice transcripts (`en`, `te`, `hi`, `kn`) into structured customer order drafts.
- **Entry Point:** `runIntakeAgent(transcript: string, language: SupportedLanguage): Promise<ExtractedOrderDraft>`
- **API Route:** `POST /api/agents/intake/extract` (`requireAuth`, `requireLeader`)
- **AI Component:**
  - Uses `@google/genai` (`ThinkingLevel.LOW`, `responseMimeType: 'application/json'`) with a strict `responseSchema` extracting:
    - `productName` (English title case, e.g., `"Cotton Bags"`, `"Handwoven Jute Pouches"`)
    - `quantity` (`INTEGER | null` — never fabricated if missing)
    - `deadlineDays` (`INTEGER | null` — never fabricated if missing)
    - `buyerName`
    - `notes`
    - `englishSummary`
    - `confidence` (`0..1`)
- **Deterministic Fallback (`deterministicFallbackParse`):**
  - Regex extraction for English, Telugu, Hindi, and Kannada quantity/day keywords (`bags`, `బ్యాగులు`, `बैग`, `ಬ್ಯಾಗ್`, `days`, `రోజులు`, `दिन`, `ದಿನ`), returning `missingFields` when numbers are absent.
- **Human Boundary:** Leader inspects, edits any field on `/voice-intake`, and clicks **Confirm Order** (`POST /api/orders`).

---

### 3.2 Pricing Agent (`server/agents/pricingAgent.ts`)
- **Purpose:** Computes transparent production cost, unit selling price, and fair member piece rate, and generates a plain-language cost fairness explanation.
- **Entry Point:** `runPricingAgent(productName: string, inputs: PricingInputs): Promise<PricingProposal>`
- **API Routes:**
  - `POST /api/agents/pricing/calculate` (`requireAuth`, `requireLeader`)
  - `POST /api/pricing/approve` (`requireAuth`, `requireLeader`)
- **Deterministic Component (`calculateOrderPricing` in `deterministicMath.ts`):**
  - `laborCost = round2(laborHours * laborRatePerHour)`
  - `totalProductionCost = round2(materialCost + laborCost + overheadCost)`
  - `expectedProfit = round2(totalProductionCost * (profitMarginPct / 100))`
  - `suggestedSellingPrice = round2(totalProductionCost + expectedProfit)`
  - `pricePerUnit = round2(suggestedSellingPrice / quantity)`
  - `workerRatePerPiece = round2(laborCost / quantity)`
- **AI Component:** Generates a 2-sentence leader-friendly explanation summarizing whether the margin protects member wages without altering any pre-computed figures.
- **Human Boundary:** Leader enters/adjusts cost inputs and explicitly approves selling price.

---

### 3.3 Allocation Agent (`server/agents/allocationAgent.ts`)
- **Purpose:** Recommends fair piece allocations across SHG members and explains each assignment transparently.
- **Entry Point:** `runAllocationAgent(orderId, productName, totalQuantity, candidates): Promise<AllocationProposal>`
- **API Routes:**
  - `POST /api/agents/allocation/suggest` (`requireAuth`, `requireLeader`)
  - `POST /api/allocation/approve` (`requireAuth`, `requireLeader`)
- **Deterministic Component (`computeFairAllocation` in `deterministicMath.ts`):**
  - Filters out members marked `'unavailable'`.
  - Scores each member using:
    - `availabilityWeight`: `1.0` (`available`) or `0.6` (`limited`)
    - `skillScore`: `1 + skillMatchCount * 0.15` (product keyword matches against member skills)
    - `workloadBalance`: `1 + (1 - pastWorkload / maxPast) * 0.15`
    - `activePenalty`: `1 / (1 + currentAssignedQty / 250)`
    - `rawScore = dailyCapacity * availabilityWeight * skillScore * workloadBalance * activePenalty`
  - Rounds shares cleanly (multiples of 5 where possible) and reconciles exact sum so `sum(suggestedQty) === totalQuantity`.
- **AI Component:** Generates concise per-member rationale JSON (`reasons[]` + `summaryNote`) referencing exact pre-computed quantities.
- **Human Boundary:** Leader can **Edit Allocation**, **Reset Allocation**, and must click **Approve Allocation** before localized member tasks (`en`, `te`, `hi`, `kn`) are created.

---

### 3.4 Tracking & Quality Agent (`server/agents/trackingQualityAgent.ts`)
- **Purpose:** Tracks production completion vs. delivery deadline, separates quality acceptance/rework from completion count, flags behind-schedule risk, and proposes work redistribution.
- **Entry Point:** `runTrackingQualityAgent(orderId, productName, totalOrderQty, remainingDays, members): Promise<TrackingAnalysis>`
- **API Routes:**
  - `GET /api/orders/:orderId/tracking`
  - `POST /api/orders/:orderId/production/update`
  - `POST /api/orders/:orderId/quality/set-member`
  - `POST /api/quality/inspect`
  - `POST /api/consolidation/redistribute`
- **Deterministic Component (`computeOrderConsolidation` in `deterministicMath.ts`):**
  - Computes `totalCompletedQty`, `pendingQty`, `acceptedPieces`, `reworkPieces`, and `completionPct`.
  - Flags lagging members when `remaining > dailyCapacity * max(1, remainingDays)` or completion ratio lags group average by `> 3.5%`.
  - Suggests transferring `min(10, max(5, floor(lagger.remaining * 0.25)))` pending pieces from the most delayed member to the highest-completion member with spare capacity.
- **AI Component:** Summarizes delivery & quality status in 2 supportive sentences for the leader.
- **Human Boundary:** Leader controls quality acceptance/rework decisions and must explicitly trigger redistribution.

---

### 3.5 Payout Agent (`server/agents/payoutAgent.ts`)
- **Purpose:** Computes member payouts strictly from quality-accepted pieces and synthesizes personal audio earnings summaries in each member's preferred language.
- **Entry Point:**
  - `runPayoutAgentCalculation(items: PayoutLineInput[]): Promise<PayoutCalculationSummary>`
  - `runPayoutAudioSummary(params): Promise<TextToSpeechResult>`
  - `buildMemberAudioScript(params): string`
- **API Routes:**
  - `GET /api/leader/payouts`
  - `POST /api/leader/payouts/approve`
  - `GET /api/members/:memberId/earnings`
  - `POST /api/member/audio-summary`
  - `GET /api/member/audio-preview`
- **Deterministic Component (`calculateGroupPayouts` in `deterministicMath.ts`):**
  - `grossEarnings = round2(acceptedPieces * ratePerPiece)`
  - `totalGroupPayout = round2(sum(grossEarnings))`
- **Speech / Audio Synthesis (`server/services/speechInterface.ts`):**
  - Generates localized scripts (`te`, `hi`, `kn`, `en`) and synthesizes WAV audio (`audioBase64`, `audio/wav`) via Gemini TTS when `GEMINI_API_KEY` is configured, falling back to browser Web Speech API + readable script when offline/unconfigured.
- **Human Boundary:** Group payout starts in `'pending_group_approval'` and moves to `'approved_by_group'` only when the Leader approves; `transfer_status` explicitly notes `'awaiting_payment_rail'` until external bank/UPI settlement.

---

## 4. Speech Interface Adapters (`server/services/speechInterface.ts`)

| Interface | Primary Provider | Optional Adapters | Fallback |
| :--- | :--- | :--- | :--- |
| `SpeechToTextProvider` | Gemini Transcribe (`GEMINI_API_KEY`) | Bhashini ULCA (`BHASHINI_API_KEY`), Whisper (`OPENAI_WHISPER_API_KEY`) | `'demo-fallback'` (regional sample transcripts / manual edit) |
| `TextToSpeechProvider` | Gemini TTS (`GEMINI_API_KEY`, PCM → RIFF WAV) | Bhashini TTS (`BHASHINI_API_KEY`) | `'demo-browser-speech'` (Web Speech API + script text) |

---

## 5. Rules for Modifying or Adding Agents
1. Place any new calculation logic inside `server/services/deterministicMath.ts`—never trust LLM output for numbers.
2. Always wrap `@google/genai` calls in `try/catch` with an immediate deterministic fallback.
3. Log every state-changing action (approval, redistribution, quality inspection, consent change) via `appendLedgerEntry()` in `server/db/schema.ts`.
4. Enforce `requireAuth`, `requireLeader`, and member `req.user.memberId === memberId` privacy checks in `server/routes/api.ts`.
