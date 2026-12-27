import { NextRequest, NextResponse } from "next/server";
import { callGemini, MissingApiKeyError, parseJsonClean } from "@/server/gemini";
import { checkRateLimit } from "@/server/rateLimit";
import type { ScanPrescriptionResponse } from "@/types/medsafe";

const MAX_IMAGE_BYTES = 4 * 1024 * 1024; // 4 MB limit
const ALLOWED_MIME = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/heic",
]);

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
        error: `Rate limit reached. Please wait ${limit.retryAfterSeconds}s before scanning again.`,
      },
      { status: 429 }
    );
  }

  try {
    const formData = await req.formData();
    const file = formData.get("image");

    if (!(file instanceof File)) {
      return NextResponse.json(
        { error: "Please upload a prescription or medicine strip image." },
        { status: 400 }
      );
    }

    if (!ALLOWED_MIME.has(file.type)) {
      return NextResponse.json(
        { error: "Unsupported image format. Use JPG, PNG, or WEBP." },
        { status: 400 }
      );
    }

    if (file.size > MAX_IMAGE_BYTES) {
      return NextResponse.json(
        { error: "Image is too large. Maximum size is 4 MB." },
        { status: 400 }
      );
    }

    const base64 = Buffer.from(await file.arrayBuffer()).toString("base64");

    const userApiKey = req.headers.get("x-gemini-api-key") || "";
    const userModel = req.headers.get("x-gemini-model") || undefined;

    const raw = await callGemini({
      apiKey: userApiKey,
      model: userModel,
      systemInstruction: `You are a careful medical prescription OCR extractor.
Read the uploaded image (prescription, pill strip, or medicine bottle label) and extract all visible medicine/drug names (include strength/dosage if legible, e.g. "Metformin 500mg").
Return ONLY valid JSON with exact keys:
- "medicines": array of concise medicine strings (empty array if none are readable).
- "notes": optional 1-sentence note if handwriting is partially unclear.`,
      parts: [
        {
          inlineData: {
            mimeType: file.type,
            data: base64,
          },
        },
        {
          text: "Extract the medicine names and strengths visible in this image.",
        },
      ],
      jsonOutput: true,
      temperature: 0.1,
    });

    const parsed = parseJsonClean<ScanPrescriptionResponse>(raw);
    const medicines = Array.isArray(parsed.medicines)
      ? parsed.medicines.map((m) => m.trim()).filter(Boolean).slice(0, 15)
      : [];

    if (medicines.length === 0) {
      return NextResponse.json(
        {
          error:
            parsed.notes ||
            "Could not clearly read any medicine names from this image. Try a clearer photo or type them manually.",
        },
        { status: 422 }
      );
    }

    return NextResponse.json({
      medicines,
      notes: parsed.notes ?? "",
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to scan prescription.";
    const status = err instanceof MissingApiKeyError ? 401 : 502;
    return NextResponse.json({ error: message }, { status });
  }
}
