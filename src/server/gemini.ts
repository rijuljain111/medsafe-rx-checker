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

export interface CallGeminiOptions {
  systemInstruction: string;
  parts: GeminiPart[];
  jsonOutput?: boolean;
  temperature?: number;
}

/**
 * Server-only Google Gemini API client.
 * Reads GEMINI_API_KEY exclusively on the backend; importing this file in a Client Component causes a build error.
 */
export async function callGemini({
  systemInstruction,
  parts,
  jsonOutput = false,
  temperature = 0.2,
}: CallGeminiOptions): Promise<string> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === "your_gemini_api_key_here") {
    throw new Error(
      "GEMINI_API_KEY is not configured. Add it to .env.local (local) or Vercel Environment Variables (production)."
    );
  }

  const model = process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    model
  )}:generateContent?key=${encodeURIComponent(apiKey)}`;

  const response = await fetch(endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      systemInstruction: {
        parts: [{ text: systemInstruction }],
      },
      contents: [
        {
          role: "user",
          parts,
        },
      ],
      generationConfig: {
        temperature,
        maxOutputTokens: 2048,
        ...(jsonOutput ? { responseMimeType: "application/json" } : {}),
      },
    }),
  });

  const data = (await response.json()) as GeminiResponse;
  if (!response.ok) {
    throw new Error(
      data?.error?.message || `Gemini API error (${response.status})`
    );
  }

  const rawText = data.candidates?.[0]?.content?.parts
    ?.map((p) => p.text ?? "")
    .join("")
    .trim();

  if (!rawText) {
    throw new Error("Gemini returned an empty response. Please try again.");
  }

  return rawText;
}

export function parseJsonClean<T>(rawText: string): T {
  const cleaned = rawText
    .replace(/^```json\s*/i, "")
    .replace(/^```\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();
  return JSON.parse(cleaned) as T;
}
