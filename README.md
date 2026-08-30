# Sentinel Prime — AI Response Risk Checker

Sentinel Prime is a Next.js web application designed to act as a robust middleware layer for enterprise AI integrations. It intercepts user queries and evaluates them for potential risks (PII, prompt injections, cost, and responsibility) using a lightweight heuristic triage engine and a fallback LLM system.

## Features

- **Risk Triage Engine:** Automatically classifies queries into green, yellow, or red risk paths in milliseconds using a fuzzy matching logic (Damerau-Levenshtein distance).
- **Fallback Mechanism:** Dynamically falls back to mock responses or alternative models (e.g., `gemini-3.5-flash-lite`) if rate limits or 429 quota errors are encountered.
- **Async Heuristic Checks:** Evaluates PII and injections securely.
- **Vercel Optimized:** Configured for seamless deployment on Vercel.

## Tech Stack

- **Framework:** Next.js (App Router)
- **Styling:** Vanilla CSS (optimized for clean UI without AI-generated markers)
- **LLM Integration:** Google Generative AI (Gemini) SDK
- **Language:** TypeScript

## Setup and Installation

1. **Clone the repository:**
   ```bash
   git clone <your-github-repo-url>
   cd sentinel-prime
   ```

2. **Install dependencies:**
   ```bash
   npm install
   ```

3. **Configure Environment Variables:**
   Create a `.env.local` file in the root directory and add your Gemini API Key:
   ```env
   GEMINI_API_KEY=your_api_key_here
   ```

4. **Run the development server:**
   ```bash
   npm run dev
   ```
   Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

## Architecture

- **`lib/pipeline/layer2_triage.ts`:** Handles the fast risk classification and fuzzy phrase matching to catch typos before they reach the LLM.
- **`lib/llm/llmClient.ts`:** Manages the API connection to Gemini models, handling errors, quotas (429), and mock fallbacks securely.
- **`components/QueryInput.tsx`:** The main frontend component for user interactions.

## Deployment

The easiest way to deploy this application is to use the [Vercel Platform](https://vercel.com/new).

Ensure that you add your `GEMINI_API_KEY` to the Vercel Environment Variables as a sensitive production key.
