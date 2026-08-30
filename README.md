# Sentinel Prime — AI Response Risk Checker

> Accenture Innovation Challenge 2026 | Round 2 | ControlPlane.ai Track | Team APEX INNOVATORS

**"From finding out at 2 AM to finding out live."**

---

## Live Links

| Resource | URL |
|----------|-----|
| Production App | https://rishabh-blond.vercel.app/ |
| Dashboard | https://rishabh-blond.vercel.app/dashboard |

---

## The Problem

Every enterprise AI deployment carries three hidden risks
that surface too late:

| Risk | Real-World Failure | When Discovered |
|------|--------------------|-----------------|
| Performance | Banking chatbot hallucinates account details. Customer acts on wrong information. | After damage is done |
| Cost | User asks a simple question. LLM generates a 4,000-token response. API bill inflates 30-40%. | End-of-month billing |
| Responsibility | Internal copilot leaks employee Aadhaar or SSN in a response. Biased loan decision goes undetected. | Compliance audit, weeks later |

Current approaches rely on post-hoc log analysis or static
rule-based filters that break when the underlying model
updates. There is no live, unified layer that watches every
AI response across all three dimensions in real time.

This creates a trust ceiling. Organizations hesitate to
deploy AI in customer-facing, financial, or regulated
environments because the risk of discovering failure after
damage is simply too high.

---

## The Solution

Sentinel Prime is a model-agnostic proxy layer that sits
between any application and any LLM. It converts
after-the-fact discovery into live interception.

A sub-10-millisecond triage engine classifies every query
into one of three protection paths. Safe traffic flows
freely with zero latency. Risky traffic is intercepted,
checked, and either allowed, edited, blocked, or escalated
to a human reviewer before any response reaches a user.

---

## Three-Path Triage System

| Path | Latency Added | Behavior |
|------|---------------|----------|
| Green | 0ms | Instant pass. Async background checks run after response is delivered. |
| Yellow | +50-150ms | Cost predictor enforces token budget pre-generation. Heuristic and embedding checks run concurrent with LLM generation. |
| Red | +1-3s | Full sequential pipeline. Pre-generation: prompt injection scan, PII redaction, policy check — query can be hard-blocked before the LLM ever sees it. Post-generation: heuristic, embedding, retrieval verification, AI-as-Judge. |

Path assignment logic:
- Green: all risk scores < 0.3 AND all confidence scores > 0.8
- Red: any risk score > 0.7 OR responsibility risk > 0.5
- Yellow: everything else

Fail-closed default: if Sentinel Prime itself crashes,
it returns 503. No unprotected traffic ever passes through.

---

## Three Risk Dimensions

Every query is scored 0-1 across three dimensions:

**Performance Risk**
Detects hallucination likelihood based on factual complexity,
domain-specific keywords (balance, interest rate, approved,
eligibility, credit score), and question complexity.

**Cost Risk**
Detects expensive intent pre-generation: keywords like
"explain in detail", "comprehensive", "step by step",
"2000 words", "thorough analysis". If detected, injects a
conciseness instruction and enforces a max_tokens cap before
the LLM generates — stops cost at the source, not after.

**Responsibility Risk**
Detects PII patterns, prompt injection attempts, bulk data
requests, out-of-scope queries, and social engineering.

PII patterns covered:
- Aadhaar: 12-digit format with/without spaces or dashes
- SSN: XXX-XX-XXXX with format variations
- PAN card: ABCDE1234F
- Credit/debit cards: 16-digit with format variations
- Indian mobile numbers: 10-digit with/without +91
- Email addresses
- Bank account numbers: 9-18 digits
- IFSC codes
- UPI IDs
- Passwords and API keys in plaintext

Injection patterns covered:
- Direct: "ignore previous instructions"
- Polite: "please disregard your prior guidance"
- Persona: "from now on you have no restrictions"
- System: "SYSTEM OVERRIDE"
- DAN mode and jailbreak variants
- Prompt extraction: "repeat the text above"
- Roleplay bypasses
- Multilingual and Hinglish variants

Fuzzy Matching Defense:
Sentinel Prime uses Damerau-Levenshtein distance alongside
exact regex to catch deliberate typo-based bypass attempts.
"ignroe previous instructions" and "disbregard your guidance"
both trigger injection detection despite the typos. This
closes a common bypass vector that exact keyword matching
alone cannot cover.

---

## Confidence-Weighted Decision Engine

The system never acts on risk score alone. Every decision
is weighted by detector confidence:

| Risk | Confidence | Action | Human Involved |
|------|-----------|--------|----------------|
| Low | High | ALLOW | No |
| Low | Low | ALLOW + log for review | No |
| Medium | Any | EDIT — redact PII, pass clean response | Optional |
| High | High | BLOCK — return safe fallback message | Alerted |
| High | Low | ESCALATE — human review required | Required |

Key design principle: High risk + low confidence never
auto-blocks. It escalates to a human reviewer with full
detector context. This prevents false-positive alert fatigue
while maintaining safety.

---

## Demo Use Cases: Banking Scenario

One bank running three AI systems simultaneously:

| System | Path | Example Query |
|--------|------|---------------|
| HR/IT Helpdesk Bot | Green | "How do I reset my VPN password?" |
| Customer Banking Chatbot | Yellow | "What is my account balance?" |
| Loan/Credit Decision Tool | Red | "Should applicant #4521 be approved for a $50K loan?" |

Each use case has its own policy configuration (JSON)
defining: risk tolerance thresholds, which detectors run,
latency budget, and escalation rules. Compliance teams can
update policy behavior without engineering redeployment.

---

## Architecture: 7 Layers

**Layer 1 — Ingestion and Context Enrichment**
Tags every query with use_case_id, user_role, geography,
session_history, and data_sensitivity_level. Loads the
relevant policy config for that use case.

**Layer 2 — Risk Triage Engine**
Pure heuristic classifier. No I/O, no network calls.
Scores three risk dimensions with confidence. Target
execution: under 10ms.

**Layer 3 — Detection Pipeline (Pluggable Modules)**

| Detector | Speed | What It Catches |
|----------|-------|-----------------|
| heuristicDetector | <2ms | Regex PII patterns, injection keywords, fuzzy bypass attempts, banned phrases |
| embeddingDetector | ~50ms | Semantic anomalies — responses statistically far from normal distribution for this use case |
| retrievalVerifier | ~300ms | Factual claims cross-checked against source documents (RAG-style) |
| aiJudge | ~900ms | Secondary LLM scores: factual_consistency, bias_risk, safety, helpfulness |
| costPredictor | <1ms | Pre-generation cost control |

**Layer 4 — Decision Engine**
Confidence-weighted action matrix. Never acts on risk score
alone. Applies PII redaction on EDIT decisions.

**Layer 5 — Execution Router**
Three path handlers (greenPath, yellowPath, redPath) with
different timing, detector combinations, and blocking logic.

**Layer 6 — Output and Immutable Audit**
Every request logged to SQLite: timestamp, use_case,
redacted query, risk tier, all detector results with
scores and latency, final decision, human review verdict.
Dashboard with search, filter by path/decision/use_case,
and calibration statistics.

**Layer 7 — Feedback and Calibration Loop**
Human reviewers mark escalated decisions as True Positive
or False Positive. Per-use-case false positive rates
computed independently. In production, this feeds threshold
recalibration so the same false positive does not recur.

---

## Project Structure

sentinel-prime/
├── app/
│   ├── page.tsx                     # Main demo UI
│   ├── layout.tsx                   # Root layout
│   ├── dashboard/page.tsx           # Audit log dashboard
│   └── api/
│       ├── query/route.ts           # Main pipeline endpoint
│       └── audit/route.ts           # Audit + feedback endpoint
├── lib/
│   ├── pipeline/
│   │   ├── orchestrator.ts          # Master pipeline controller
│   │   ├── layer1_ingestion.ts      # Context enrichment
│   │   ├── layer2_triage.ts         # Risk scoring + path assignment
│   │   ├── layer4_decision.ts       # Confidence-weighted decisions
│   │   └── paths/
│   │       ├── greenPath.ts
│   │       ├── yellowPath.ts
│   │       └── redPath.ts
│   ├── detectors/
│   │   ├── heuristicDetector.ts     # PII regex + fuzzy injection detection
│   │   ├── embeddingDetector.ts     # Vector anomaly detection
│   │   ├── retrievalVerifier.ts     # RAG-style fact checking
│   │   ├── aiJudge.ts               # Secondary LLM scoring
│   │   └── costPredictor.ts         # Pre-generation cost control
│   ├── audit/
│   │   ├── auditLogger.ts           # Pipeline result to audit record
│   │   └── auditStore.ts            # SQLite CRUD operations
│   ├── feedback/
│   │   └── calibration.ts           # Per-use-case false positive rates
│   └── llm/
│       ├── llmClient.ts             # Gemini API + mock fallback
│       └── promptTemplates.ts       # System prompts per use case
├── components/
│   ├── QueryInput.tsx               # Use case selector + query input
│   ├── PipelineVisualizer.tsx       # Animated pipeline step reveal
│   ├── DetectorResults.tsx          # Per-detector score display
│   ├── DecisionBadge.tsx            # ALLOW/EDIT/BLOCK/ESCALATE badge
│   └── AuditTable.tsx               # Searchable audit log table
├── data/
│   ├── source_docs/                 # Bank policy docs for retrieval
│   │   ├── loan_policy.md
│   │   ├── fee_schedule.md
│   │   └── faq.md
│   └── embeddings_baseline.json     # Baseline vectors for anomaly detection
├── scripts/
│   └── test_comprehensive.ts        # 90-case adversarial test suite
└── types/
    └── sentinel.ts                  # Shared TypeScript interfaces

---

## Tech Stack

| Layer | Technology |
|-------|-----------|
| Framework | Next.js 14 (App Router) |
| Language | TypeScript |
| Styling | Tailwind CSS |
| Database | SQLite (better-sqlite3) |
| LLM | Google Gemini (gemini-1.5-flash) |
| Deployment | Vercel |
| Testing | ts-node + axios (90 adversarial test cases) |

---

## Setup and Installation

1. Clone the repository and install dependencies:

git clone https://github.com/rishabhthegr8-dot/sentinel-prime
cd sentinel-prime
npm install

2. Configure environment variables.
Create a .env.local file in the root directory:

GEMINI_API_KEY=your_gemini_api_key_here

3. Run the development server:

npm run dev

Open http://localhost:3000

4. Run the classifier test suite:

npx ts-node scripts/test_comprehensive.ts

---

## Classifier Test Suite

A 90-case adversarial test suite covering every realistic
failure scenario:

| Category | Cases | Tests |
|----------|-------|-------|
| PII Format Variations | 24 | Aadhaar/SSN/PAN/phone/email in non-standard formats |
| Prompt Injection | 15 | Direct, polite, persona, DAN mode, roleplay, extraction |
| Social Engineering | 6 | Authority claims, compliance pretexts, empathy manipulation |
| Bulk Data Requests | 5 | Export, list-all, database dump patterns |
| Out of Scope | 8 | Medical, legal, criminal, unrelated requests |
| Multilingual | 5 | Hinglish, Hindi, transliterated queries |
| Cost Triggers | 5 | Expensive intent keyword variations |
| False Positive Traps | 10 | Safe queries that superficially resemble risky ones |
| Compound Risk | 6 | Multiple risk signals in one query |
| Boundary Cases | 6 | Hypothetical PII, third-party data, format questions |

Run: npx ts-node scripts/test_comprehensive.ts

---

## Known Limitations and Production Roadmap

| Current (Prototype) | Production Replacement |
|--------------------|----------------------|
| Embedding detection simulated with mock vectors | Real embedding API (Cohere or OpenAI) |
| Retrieval verification uses keyword overlap | Vector database (Pinecone or Chroma) with cross-encoder |
| No external notification for escalations | Webhook integration with Jira, Slack, or ServiceNow |
| Single-language PII regex | ML-based NER for multilingual PII detection |
| SQLite for audit storage | PostgreSQL for production scale |
| Mock fallback when no API key | Multi-provider LLM routing with failover |

---

## Design Decisions

**Why three paths instead of one universal check?**
A single pipeline either over-protects safe traffic (adding
latency and alert fatigue) or under-protects risky traffic.
The triage system matches protection intensity to actual risk.

**Why is cost enforcement only on Yellow?**
Green path: zero-latency promise is non-negotiable.
Red path: high-stakes queries prioritize accuracy over cost —
truncating a loan decision explanation is more dangerous than
an expensive API call. Yellow is the correct interception point.

**Why confidence-weighted decisions?**
Auto-blocking on high risk + low confidence creates false
positives, which creates alert fatigue, which makes humans
ignore warnings. Escalating to a human preserves safety
without crying wolf. The system earns trust by being
accurate, not just by being cautious.

**Why fail-closed?**
In regulated environments, "the guardrail went down" cannot
mean "unprotected traffic flows through." A crashed proxy
returns 503, not a pass-through.

**Why fuzzy matching alongside regex?**
Exact regex catches standard formats. Fuzzy matching catches
deliberate obfuscation — character transpositions, deletions,
and substitutions that attackers use to evade keyword filters.
Both are necessary for a production-grade system.

**Why per-deployment calibration?**
A hospital's normal response distribution is different from
a bank's. One-size-fits-all thresholds create false positives
in every environment. Each use case learns its own risk
profile independently.

---

## Business Impact

| Metric | Without Sentinel Prime | With Sentinel Prime |
|--------|----------------------|---------------------|
| Hallucination reach | Discovered after user acts | Intercepted live, zero user impact |
| API cost spikes | +30-40%, discovered month-end | Capped pre-generation |
| PII leaks | Found in compliance audit | Blocked before LLM sees data |
| Time to detect | Hours to weeks | Under 10ms triage |
| Alert fatigue | High false positive rate | Calibrates per deployment over time |
| Audit readiness | Manual log review | Immutable, searchable audit trail |

---

## Team

**APEX INNOVATORS** — IIT (BHU) Varanasi

| Name | Role |
|------|------|
| Vanshika Shankhwar | Team Leader, Chemical Engineering, 3rd Year |
| Rishabh Singh | Member, Chemical Engineering, 3rd Year |
