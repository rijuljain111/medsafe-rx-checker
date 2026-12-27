import { NextRequest, NextResponse } from "next/server";
import { callGemini, MissingApiKeyError, parseJsonClean } from "@/server/gemini";
import { checkRateLimit } from "@/server/rateLimit";
import type {
  ExplanationLanguage,
  InteractionReport,
  MedicineCheckRequest,
} from "@/types/medsafe";

const MAX_MEDICINES = 15;
const MAX_CONTEXT_LEN = 800;
const MAX_QUESTION_LEN = 800;

const LANGUAGE_INSTRUCTION: Record<ExplanationLanguage, string> = {
  english: "Write all explanations in clear, everyday plain English.",
  hindi:
    "Write all explanations, summaries, warnings, and doctor questions in simple, everyday Hindi (Devanagari script), keeping medicine names clear.",
  hinglish:
    "Write all explanations in simple, natural Hinglish (Hindi written in English letters, easy for Indian patients to understand).",
};

function getClientIp(req: NextRequest): string {
  const forwarded = req.headers.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0]?.trim() || "unknown";
  return req.headers.get("x-real-ip") || "unknown";
}

export async function POST(req: NextRequest) {
  const limit = checkRateLimit(getClientIp(req));
  if (!limit.allowed) {
    return NextResponse.json(
      {
        error: `Rate limit reached. Please wait ${limit.retryAfterSeconds}s before trying again.`,
      },
      { status: 429 }
    );
  }

  let body: MedicineCheckRequest;
  try {
    body = (await req.json()) as MedicineCheckRequest;
  } catch {
    return NextResponse.json(
      { error: "Invalid JSON request body." },
      { status: 400 }
    );
  }

  const medicines = (body.medicines ?? [])
    .map((m) => m.trim())
    .filter(Boolean)
    .slice(0, MAX_MEDICINES);

  if (medicines.length === 0) {
    return NextResponse.json(
      { error: "Add at least 1 medicine (2 or more to check interactions)." },
      { status: 400 }
    );
  }

  const patientContext = (body.patientContext ?? "").trim();
  if (patientContext.length > MAX_CONTEXT_LEN) {
    return NextResponse.json(
      { error: `Patient notes must be under ${MAX_CONTEXT_LEN} characters.` },
      { status: 400 }
    );
  }

  const userApiKey = req.headers.get("x-gemini-api-key") || "";
  const userModel = req.headers.get("x-gemini-model") || undefined;

  const langGuide =
    LANGUAGE_INSTRUCTION[body.language] ?? LANGUAGE_INSTRUCTION.english;

  try {
    if (body.action === "analyze") {
      const prompt = [
        `Medicines List (${medicines.length}): ${medicines.join(", ")}`,
        patientContext ? `Patient Notes / Conditions: ${patientContext}` : "",
        "Check all drug-drug interactions, duplicate active ingredients, and key food/timing precautions.",
      ]
        .filter(Boolean)
        .join("\n\n");

      const raw = await callGemini({
        apiKey: userApiKey,
        model: userModel,
        systemInstruction: `You are a clinical pharmacology assistant helping everyday patients understand medicine safety.
${langGuide}
Avoid scary or overly technical jargon. Be accurate, conservative, and never tell the user to stop a prescribed medicine without consulting their doctor.
Return ONLY valid JSON with exact keys:
- "overallRisk": exactly one of "Severe", "Moderate", or "Low".
- "summary": 2-sentence plain-language overview of safety across this combination.
- "interactions": array of objects (empty array if only 1 medicine or no notable interactions), each with:
  - "pair": e.g. "Warfarin + Ibuprofen"
  - "severity": exactly one of "Major", "Moderate", or "Minor"
  - "simpleExplanation": 1-2 sentences explaining why they clash in simple words
  - "watchForSymptoms": warning signs the patient should watch out for
  - "practicalGuidance": safe next step (e.g. ask doctor about alternative, spacing timing, etc.)
- "foodAndLifestyleWarnings": array of 2-4 concise strings (e.g., alcohol, grapefruit, dairy/antacid spacing, taking with food).
- "questionsForDoctor": array of 3 concise questions the patient can show their doctor or pharmacist.`,
        parts: [{ text: prompt }],
        jsonOutput: true,
        temperature: 0.2,
      });

      const report = parseJsonClean<InteractionReport>(raw);
      return NextResponse.json({ report });
    }

    if (body.action === "followup") {
      const question = (body.question ?? "").trim();
      if (!question) {
        return NextResponse.json(
          { error: "Please enter a question." },
          { status: 400 }
        );
      }
      if (question.length > MAX_QUESTION_LEN) {
        return NextResponse.json(
          { error: `Question must be under ${MAX_QUESTION_LEN} characters.` },
          { status: 400 }
        );
      }

      const historyText = (body.history ?? [])
        .slice(-6)
        .map((m) => `${m.role === "user" ? "Patient" : "Assistant"}: ${m.content}`)
        .join("\n");

      const prompt = [
        `Active Medicines: ${medicines.join(", ")}`,
        patientContext ? `Patient Context: ${patientContext}` : "",
        historyText ? `Recent Q&A:\n${historyText}` : "",
        `Patient Question: ${question}`,
      ]
        .filter(Boolean)
        .join("\n\n");

      const answer = await callGemini({
        apiKey: userApiKey,
        model: userModel,
        systemInstruction: `You are a helpful, cautious medicine-safety assistant. ${langGuide}
Answer the patient's question simply and clearly based on their medicine list. Always remind them to confirm changes with a licensed doctor or pharmacist.`,
        parts: [{ text: prompt }],
        jsonOutput: false,
        temperature: 0.3,
      });

      return NextResponse.json({ answer });
    }

    return NextResponse.json({ error: "Invalid action." }, { status: 400 });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Unexpected server error.";
    const status = err instanceof MissingApiKeyError ? 401 : 502;
    return NextResponse.json({ error: message }, { status });
  }
}
