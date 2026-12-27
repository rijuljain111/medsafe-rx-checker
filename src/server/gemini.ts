import "server-only";

type GeminiPart =
  | { text: string }
  | { inlineData: { mimeType: string; data: string } };

interface GeminiResponse {
  candidates?: Array<{
    content?: {
      parts?: Array<{ text?: string }>;
    };
  }>;
  error?: {
    message?: string;
  };
}

export class MissingApiKeyError extends Error {
  constructor() {
    super(
      "Please enter your own Google Gemini API key using the 'Add Gemini Key' button in the bottom-right corner."
    );
    this.name = "MissingApiKeyError";
  }
}

export interface CallGeminiOptions {
  apiKey?: string;
  model?: string;
  systemInstruction: string;
  parts: GeminiPart[];
  jsonOutput?: boolean;
  temperature?: number;
}

/**
 * BYOK server helper: calls Google Gemini exclusively with the visitor's own API key.
 * Never falls back to any server/owner GEMINI_API_KEY.
 */
export async function callGemini({
  apiKey,
  model,
  systemInstruction,
  parts,
  jsonOutput = false,
  temperature = 0.2,
}: CallGeminiOptions): Promise<string> {
  const key = (apiKey ?? "").trim();
  if (!key) throw new MissingApiKeyError();

  const normalized = (model || "gemini-3.5-flash").trim().replace(/^models\//, "");
  const candidates =
    normalized === "gemini-3.5-flash"
      ? ["gemini-3.5-flash", "3.5-flash"]
      : normalized === "3.5-flash"
        ? ["3.5-flash", "gemini-3.5-flash"]
        : [normalized];

  let lastErr: Error = new Error("Gemini request failed.");
  for (const cand of candidates) {
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
      cand
    )}:generateContent?key=${encodeURIComponent(key)}`;

    const response = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: systemInstruction }] },
        contents: [{ role: "user", parts }],
        generationConfig: {
          temperature,
          maxOutputTokens: 2048,
          ...(jsonOutput ? { responseMimeType: "application/json" } : {}),
        },
      }),
    });

    const data = (await response.json()) as GeminiResponse;
    if (response.ok) {
      const rawText = data.candidates?.[0]?.content?.parts
        ?.map((p) => p.text ?? "")
        .join("")
        .trim();
      if (!rawText) throw new Error("Gemini returned an empty response. Please try again.");
      return rawText;
    }

    lastErr = new Error(
      data?.error?.message || `Gemini API error (${response.status})`
    );
    if (response.status !== 404) throw lastErr;
  }

  throw lastErr;
}

export function parseJsonClean<T>(rawText: string): T {
  const cleaned = rawText
    .replace(/^```json\s*/i, "")
    .replace(/^```\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();
  return JSON.parse(cleaned) as T;
}
