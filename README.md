# MedSafe Rx — Drug-Drug Interaction & Prescription Checker

A full-stack **HealthTech** web app built with **Next.js (App Router) + TypeScript + Tailwind CSS** and **Google Gemini** (`gemini-3.5-flash-lite`).

## Features
- **Scan Prescription / Medicine Strip (Gemini Vision):** Upload a JPG, PNG, or WEBP photo of a prescription or medicine strip to automatically extract medicine names.
- **Type & Manage Medicines:** Add medicines as interactive pills or load realistic clinical test presets.
- **Plain-Language Interaction Report:** Flags `Major`, `Moderate`, and `Minor` drug-drug interactions, warning symptoms, food/drink precautions, and tailored questions for your doctor.
- **Multilingual Output:** Switch between **English**, **Hindi (हिंदी)**, and **Hinglish**.
- **Follow-up Patient Q&A:** Ask simple follow-up questions grounded in the active medicine list.

## Architecture & API Key Security
- **Server-only backend (`src/server/`):** Marked with `import "server-only";` so `GEMINI_API_KEY` can never be bundled into frontend code.
- **Backend API routes (`src/app/api/`):**
  - `/api/scan` — Multimodal prescription OCR extraction (4 MB image cap).
  - `/api/analyze` — Drug-drug interaction report & follow-up Q&A.
- **Rate limiting:** `src/server/rateLimit.ts` caps public requests to 20 per minute per IP.
- **Secrets protection:** `.gitignore` ignores `.env*` files except `.env.example`.

## Run Locally
```powershell
copy .env.example .env.local
# Add your GEMINI_API_KEY inside .env.local

npm install
npm run dev
```
Open [http://localhost:3000](http://localhost:3000).

## Deploy to Vercel
1. Push `medsafe-rx-checker` to GitHub (public or private).
2. Import the repository at [vercel.com](https://vercel.com).
3. Add `GEMINI_API_KEY` in Vercel **Environment Variables** and deploy.
