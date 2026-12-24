# MedSafe Rx — Drug-Drug Interaction & Prescription Checker

[![Live App](https://img.shields.io/badge/Live%20Demo-medsafe--rx--checker.vercel.app-f59e0b?style=for-the-badge&logo=vercel&logoColor=white)](https://medsafe-rx-checker.vercel.app)

> **Live App:** [https://medsafe-rx-checker.vercel.app](https://medsafe-rx-checker.vercel.app)
>
> **Safety disclaimer:** Educational medication safety aid only. AI checks can miss rare clinical factors—never start, stop, or alter prescribed medicines without consulting a licensed doctor or pharmacist.

**MedSafe Rx** reads medicine names and strengths from **prescription or pill-strip photos** (via Gemini Vision OCR) or manual entry, then checks potential **drug-drug interactions**, duplicate active ingredients, symptom watches, and food/timing warnings in **English**, **Hindi (हिंदी)**, or **Hinglish**, with contextual follow-up Q&A.

---

## How It Works & Architecture

### 1. Stage 1 — Prescription Vision OCR (`POST /api/scan`)
- Accepts multipart image uploads (`image/jpeg`, `image/png`, `image/webp`, `image/heic`, capped at **`4 MB`**).
- Runs server-side **Gemini Vision** (`temperature: 0.1` for faithful transcription, JSON mode, `server-only` module) to extract normalized medicine names/strengths (`capped at 15` items) plus legibility notes.
- Returns `HTTP 422` when no readable medicine name can be extracted, prompting a clearer photo or manual entry.

### 2. Stage 2 — Interaction & Duplicate-Ingredient Analysis (`POST /api/analyze`)
Accepts up to **`15` medicines**, optional `patientContext` (`≤ 800` chars for age, conditions, allergies), and target language (`english`, `hindi`, or `hinglish`):

| Action | Params | Structured Output |
| --- | --- | --- |
| `analyze` | `temperature: 0.2`, JSON mode | `overallRisk` (`Severe` \| `Moderate` \| `Low`), `summary`, `interactions[]` (`pair`, `severity`: `Major` \| `Moderate` \| `Minor`, `simpleExplanation`, `watchForSymptoms`, `practicalGuidance`), `foodAndLifestyleWarnings` (`2–4`), `questionsForDoctor` (`3`) |
| `followup` | `temperature: 0.3`, `question ≤ 800` chars, last **6** chat turns | Plain-text grounded follow-up answer referencing the active list and patient context |

Prompt rules explicitly instruct checking **duplicate active ingredients** (e.g., overlapping NSAIDs or paracetamol across combination strips) alongside pairwise interactions.

### 3. Built-In Sample Scenarios
- **Blood Thinner + Painkillers:** Warfarin 5 mg, Aspirin 75 mg, Ibuprofen 400 mg
- **Cholesterol + Antibiotic:** Atorvastatin 20 mg, Clarithromycin 500 mg, Amlodipine 5 mg
- **Diabetes + Fever Combo:** Metformin 500 mg, Paracetamol 500 mg, Cetirizine 10 mg

---

## Tech Stack & Security

- **Framework:** Next.js `15` (App Router), React `19`, TypeScript `5.8`, Tailwind CSS, Lucide React
- **AI Security:** `import "server-only"` keeps `GEMINI_API_KEY` off the client; `maxOutputTokens: 2048` (default `gemini-3.5-flash-lite`); `4 MB` image guard; in-memory IP rate limit of **`20` requests / `60 s`** (`HTTP 429`).
- **Zero Persistence:** No database; prescription images and medicine lists are processed transiently per request.

---

## Caveats

- Interaction analysis is **LLM-based** and does **not** cross-reference external clinical pharmacology registries such as RxNorm, OpenFDA, or DrugBank.
- Supports `english`, `hindi`, and `hinglish`; after changing the language selector, click **Analyze** again to regenerate the report in the new language.

---

## Environment Variables

| Variable | Required | Purpose |
| --- | --- | --- |
| `GEMINI_API_KEY` | Required | Server-side Gemini Vision OCR & interaction check key |
| `GEMINI_MODEL` | Optional | Overrides default model (`gemini-3.5-flash-lite`) |

---

## Run Locally

```bash
copy .env.example .env.local
# Add GEMINI_API_KEY
npm install
npm run dev
```

Build & lint: `npm run build && npm run start && npm run lint`.

---

## Author

Built by **Rijul Jain** · Computer Science & Bioscience, Uka Tarsadia University, Bardoli  
Portfolio: [https://rijul-jain.vercel.app](https://rijul-jain.vercel.app)
