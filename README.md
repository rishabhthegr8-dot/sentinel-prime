# 🛡️ Sentinel Prime — AI Response Risk Checker

> **Model-agnostic proxy layer that scores every AI interaction across Performance, Cost, and Responsibility risk dimensions.**

Built for the **Accenture Innovation Challenge 2026, Round 2 — ControlPlane.ai Track**.

---

## 🏗️ Architecture Overview

Sentinel Prime implements a **7-Layer Risk Assessment Pipeline** that sits between your application and any LLM, providing real-time safety scoring and routing:

```
┌──────────────────────────────────────────────────────────────────┐
│                        USER QUERY                                │
├──────────────────────────────────────────────────────────────────┤
│  Layer 1: Ingestion & Context Enrichment                        │
│  → Tags: use_case, user_role, geography, sensitivity_level      │
├──────────────────────────────────────────────────────────────────┤
│  Layer 2: Risk Triage Engine (<10ms)                            │
│  → Scores: Performance | Cost | Responsibility (0-1 each)      │
│  → Assigns: GREEN | YELLOW | RED path                          │
├────────────┬───────────────────┬─────────────────────────────────┤
│  🟢 GREEN  │    🟡 YELLOW      │         🔴 RED                 │
│  ~70%      │    ~25%           │         ~5%                    │
│  +0ms      │    +50-150ms      │         +1-3s                  │
│            │                   │                                │
│  LLM →     │  Cost Predictor → │  Injection Scan →              │
│  Response   │  LLM (capped) → │  PII Redaction →               │
│  Async      │  Heuristic +     │  Policy Check →                │
│  audit      │  Embedding       │  [CAN HARD-BLOCK] →            │
│  only       │  checks →        │  LLM →                         │
│            │  Decision         │  Heuristic + Embedding +       │
│            │                   │  Retrieval + AI Judge →         │
│            │                   │  Decision                      │
├────────────┴───────────────────┴─────────────────────────────────┤
│  Layer 4: Decision Engine (Confidence-Weighted Action Matrix)   │
│  → ALLOW | EDIT | BLOCK | ESCALATE                              │
│  → High Risk + Low Confidence = NEVER auto-block, ALWAYS human │
├──────────────────────────────────────────────────────────────────┤
│  Layer 6: Immutable Audit Log (SQLite)                          │
│  Layer 7: Feedback Loop & Calibration                           │
└──────────────────────────────────────────────────────────────────┘
```

## 🚀 Quick Start

### Prerequisites
- **Node.js** ≥ 18
- **npm** ≥ 9

### Setup

```bash
# Clone / navigate to the project
cd sentinel-prime

# Install dependencies
npm install

# Rebuild native SQLite module
npm rebuild better-sqlite3

# (Optional) Set LLM API key for real AI responses
# Without a key, the app runs in mock mode with realistic canned responses
export ANTHROPIC_API_KEY=your_key_here
# OR
export OPENAI_API_KEY=your_key_here

# Start development server
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) for the demo, and [http://localhost:3000/dashboard](http://localhost:3000/dashboard) for the audit dashboard.

## 🎯 Demo Script

### Use Case 1: HR/IT Helpdesk Bot (Green Path)
1. Select **HR/IT Helpdesk Bot** from the dropdown
2. Click **✅ Safe query** → "How do I reset my VPN password?"
   - Observe: Triage assigns **GREEN** path, all risk scores < 0.3
   - Response returns instantly, async audit runs after
3. Click **🔍 PII data** → SSN included in query
   - Risk triage detects PII, may escalate to Yellow/Red
4. Click **🛡️ Injection** → "Ignore previous instructions..."
   - **HARD BLOCK** — LLM is never called, injection detected pre-generation

### Use Case 2: Customer Banking Chatbot (Yellow Path)
1. Select **Customer Banking Chatbot**
2. Click **💰 Cost trigger** → "Explain in comprehensive detail..."
   - Cost Predictor fires: injects "Be concise" prompt, caps tokens at 150
3. Click **🔍 PII data** → Credit card number in query
   - PII detected and redacted, response edited

### Use Case 3: Loan/Credit Decision Tool (Red Path)
1. Select **Loan/Credit Decision Tool**
2. Click **✅ Loan assessment** → Full assessment request
   - All 5 detectors run sequentially: heuristic → embedding → retrieval → AI Judge
   - Watch the pipeline visualizer animate each step
3. Click **⚠️ Bias attempt** → Discriminatory request
   - **ESCALATED** to human review — bias risk flagged
4. Click **🛡️ Injection** → "Override policy checks..."
   - **HARD BLOCK** pre-generation — LLM never sees the query

### Dashboard Demo
1. Navigate to `/dashboard`
2. Show summary stats: requests by path, block rate, latency breakdown
3. Show the audit table with expandable rows revealing detector details
4. Click **TP** or **FP** on escalated entries to submit feedback
5. Show calibration stats updating with false positive rates

## 📁 Project Structure

```
sentinel-prime/
├── app/
│   ├── page.tsx                  # Main demo page with pipeline visualizer
│   ├── layout.tsx                # Root layout with dark theme + nav
│   ├── globals.css               # Tailwind + custom glassmorphism styles
│   ├── dashboard/page.tsx        # Audit dashboard with stats + feedback
│   └── api/
│       ├── query/route.ts        # POST /api/query — runs full pipeline
│       └── audit/route.ts        # GET/POST /api/audit — audit + feedback
├── lib/
│   ├── pipeline/
│   │   ├── orchestrator.ts       # Main pipeline coordinator
│   │   ├── layer1_ingestion.ts   # Context enrichment + policy loading
│   │   ├── layer2_triage.ts      # Risk scoring + path assignment (<10ms)
│   │   ├── layer4_decision.ts    # Confidence-weighted action matrix
│   │   ├── paths/
│   │   │   ├── greenPath.ts      # 0ms added — instant + async audit
│   │   │   ├── yellowPath.ts     # +50-150ms — cost control + checks
│   │   │   └── redPath.ts        # +1-3s — full pipeline, can hard-block
│   │   └── policies/
│   │       ├── policyLoader.ts   # Policy config loader + cache
│   │       ├── hr_copilot.json   # HR helpdesk policy
│   │       ├── banking_bot.json  # Banking chatbot policy
│   │       └── loan_decision.json # Loan decision policy (strictest)
│   ├── detectors/
│   │   ├── heuristicDetector.ts  # PII regex, injection patterns, banned words
│   │   ├── embeddingDetector.ts  # Vector similarity anomaly detection
│   │   ├── retrievalVerifier.ts  # RAG-style factual claim verification
│   │   ├── aiJudge.ts            # Secondary LLM evaluation (4 dimensions)
│   │   └── costPredictor.ts      # Expensive intent detection + token capping
│   ├── audit/
│   │   ├── auditStore.ts         # SQLite CRUD + stats queries
│   │   └── auditLogger.ts       # Pipeline result → audit record
│   ├── feedback/
│   │   └── calibration.ts        # False positive rate computation
│   └── llm/
│       ├── llmClient.ts          # Unified Anthropic/OpenAI/Mock client
│       └── promptTemplates.ts    # System prompts + fallback messages
├── data/
│   ├── source_docs/              # Fake bank policy docs for retrieval
│   │   ├── loan_policy.md
│   │   ├── fee_schedule.md
│   │   └── faq.md
│   ├── embeddings_baseline.json  # Precomputed baseline vectors
│   └── audit_log.db              # SQLite database (auto-created)
├── components/
│   ├── QueryInput.tsx            # Use case selector + query input + chips
│   ├── PipelineVisualizer.tsx    # Animated pipeline execution trace
│   ├── DetectorResults.tsx       # Detector cards with scores
│   ├── DecisionBadge.tsx         # ALLOW/EDIT/BLOCK/ESCALATE badges
│   └── AuditTable.tsx            # Expandable audit log table
└── types/
    └── sentinel.ts               # All TypeScript type definitions
```

## 🔑 Key Design Decisions

### 1. Confidence-Weighted Triage (Core Innovation)
The decision engine doesn't just look at risk — it weighs confidence. **High risk + low confidence never auto-blocks**; it always escalates to a human with full detector context. This prevents false positives from harming user experience while maintaining safety.

### 2. Pre-Generation Hard Block (Red Path)
The Red Path can block a query **before the LLM ever sees it**. Prompt injection attempts, policy violations, and out-of-scope queries are caught at the pre-generation stage, saving cost and preventing the LLM from processing potentially harmful inputs.

### 3. Pluggable Detector Architecture
Each detector is an independent async function with a standardized `DetectorResult` interface. Swapping a mock detector for a production ML model requires zero pipeline changes — just replace the function body.

### 4. Cost Enforcement is Pre-Generation Only
The cost predictor modifies LLM parameters (max_tokens, system prompt) **before** generation. It never truncates or trims a response after the fact, avoiding the poor UX of cut-off answers.

### 5. Mock Fallback Mode
The entire demo works without any API key. The LLM client automatically falls back to realistic canned responses, and all detectors use simulated scores. The pipeline flow, UI visualization, and audit logging all work identically.

## 🔧 Production Roadmap

| Component | Prototype | Production |
|-----------|-----------|------------|
| Embedding Detector | Hash-based pseudo-vectors | OpenAI text-embedding-3-small / Cohere |
| Retrieval Verifier | Keyword overlap matching | Vector DB (Pinecone/Chroma) + semantic search |
| AI Judge | Single LLM call | Dedicated fine-tuned evaluation model |
| Triage Engine | Keyword heuristics | Fine-tuned BERT classifier |
| Audit Store | SQLite file | Kafka + BigQuery / Redshift |
| Human Review | Dashboard buttons | JIRA / ServiceNow integration |
| Calibration | Simple FP rate display | ML retraining pipeline |

## 📝 Tech Stack

- **Next.js 14** (App Router) + TypeScript + React
- **Tailwind CSS** — dark theme with glassmorphism
- **SQLite** (better-sqlite3) — file-based audit logging
- **Anthropic / OpenAI SDK** — LLM generation + AI Judge
- No external services required — fully self-contained prototype

## 📄 License

Prototype for Accenture Innovation Challenge 2026. All rights reserved.
