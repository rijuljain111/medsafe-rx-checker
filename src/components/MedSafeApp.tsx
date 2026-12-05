"use client";

import React, { useRef, useState } from "react";
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  ClipboardList,
  HeartPulse,
  Info,
  Loader2,
  MessageCircle,
  Pill,
  Plus,
  Send,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Utensils,
  X,
} from "lucide-react";
import type {
  ExplanationLanguage,
  InteractionReport,
  RiskLevel,
} from "@/types/medsafe";

const SAMPLE_COMBOS: Array<{
  label: string;
  medicines: string[];
  context: string;
}> = [
  {
    label: "Blood Thinner + Painkillers",
    medicines: ["Warfarin 5mg", "Aspirin 75mg", "Ibuprofen 400mg"],
    context: "Taking Warfarin daily after heart valve surgery; knee pain.",
  },
  {
    label: "Cholesterol + Antibiotic",
    medicines: ["Atorvastatin 20mg", "Clarithromycin 500mg", "Amlodipine 5mg"],
    context: "Started 7-day antibiotic course for chest infection.",
  },
  {
    label: "Diabetes + Fever Combo",
    medicines: ["Metformin 500mg", "Paracetamol 500mg", "Cetirizine 10mg"],
    context: "Type 2 diabetes, mild fever and sneezing.",
  },
];

interface ChatMsg {
  role: "user" | "assistant";
  content: string;
}

function getRiskBadgeStyle(risk: RiskLevel): {
  banner: string;
  badge: string;
  label: string;
} {
  if (risk === "Severe") {
    return {
      banner: "border-rose-500/40 bg-rose-500/10 text-rose-100",
      badge: "bg-rose-500/20 text-rose-300 ring-1 ring-rose-500/50",
      label: "High / Severe Interaction Risk",
    };
  }
  if (risk === "Moderate") {
    return {
      banner: "border-amber-500/40 bg-amber-500/10 text-amber-100",
      badge: "bg-amber-500/20 text-amber-300 ring-1 ring-amber-500/50",
      label: "Moderate Caution Advised",
    };
  }
  return {
    banner: "border-emerald-500/40 bg-emerald-500/10 text-emerald-100",
    badge: "bg-emerald-500/20 text-emerald-300 ring-1 ring-emerald-500/50",
    label: "Low Risk / Generally Compatible",
  };
}

export default function MedSafeApp() {
  const [medicines, setMedicines] = useState<string[]>(
    SAMPLE_COMBOS[0].medicines
  );
  const [medInput, setMedInput] = useState<string>("");
  const [patientContext, setPatientContext] = useState<string>(
    SAMPLE_COMBOS[0].context
  );
  const [language, setLanguage] = useState<ExplanationLanguage>("english");

  const [scanning, setScanning] = useState<boolean>(false);
  const [scanNote, setScanNote] = useState<string | null>(null);
  const [analyzing, setAnalyzing] = useState<boolean>(false);
  const [report, setReport] = useState<InteractionReport | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [question, setQuestion] = useState<string>("");
  const [chatHistory, setChatHistory] = useState<ChatMsg[]>([]);
  const [asking, setAsking] = useState<boolean>(false);

  const imageInputRef = useRef<HTMLInputElement>(null);

  function addMedicine(raw: string) {
    const cleaned = raw.trim();
    if (!cleaned) return;
    if (medicines.length >= 15) {
      setError("Maximum 15 medicines can be checked at once.");
      return;
    }
    if (!medicines.some((m) => m.toLowerCase() === cleaned.toLowerCase())) {
      setMedicines((prev) => [...prev, cleaned]);
    }
    setMedInput("");
    setError(null);
  }

  function removeMedicine(index: number) {
    setMedicines((prev) => prev.filter((_, i) => i !== index));
  }

  async function handleScanPrescription(file: File | undefined) {
    if (!file) return;
    setError(null);
    setScanNote(null);
    setScanning(true);

    try {
      const formData = new FormData();
      formData.append("image", file);

      const res = await fetch("/api/scan", {
        method: "POST",
        body: formData,
      });

      const data = (await res.json()) as {
        medicines?: string[];
        notes?: string;
        error?: string;
      };

      if (!res.ok || !data.medicines) {
        throw new Error(data.error || "Could not scan prescription image.");
      }

      setMedicines(data.medicines);
      setReport(null);
      setChatHistory([]);
      setScanNote(
        `Scanned ${data.medicines.length} medicine${
          data.medicines.length > 1 ? "s" : ""
        }${data.notes ? ` • ${data.notes}` : ""}`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Image scan failed.");
    } finally {
      setScanning(false);
      if (imageInputRef.current) imageInputRef.current.value = "";
    }
  }

  async function handleAnalyze() {
    if (medicines.length === 0 || analyzing) return;
    setError(null);
    setAnalyzing(true);
    setChatHistory([]);

    try {
      const res = await fetch("/api/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "analyze",
          medicines,
          patientContext,
          language,
        }),
      });

      const data = (await res.json()) as {
        report?: InteractionReport;
        error?: string;
      };

      if (!res.ok || !data.report) {
        throw new Error(data.error || "Failed to analyze interactions.");
      }
      setReport(data.report);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setAnalyzing(false);
    }
  }

  async function handleFollowup() {
    const q = question.trim();
    if (!q || medicines.length === 0 || asking) return;

    setError(null);
    setAsking(true);
    const updated: ChatMsg[] = [...chatHistory, { role: "user", content: q }];
    setChatHistory(updated);
    setQuestion("");

    try {
      const res = await fetch("/api/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "followup",
          medicines,
          patientContext,
          language,
          question: q,
          history: chatHistory,
        }),
      });

      const data = (await res.json()) as { answer?: string; error?: string };
      if (!res.ok || !data.answer) {
        throw new Error(data.error || "Failed to answer question.");
      }

      setChatHistory([
        ...updated,
        { role: "assistant", content: data.answer },
      ]);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setAsking(false);
    }
  }

  return (
    <div className="mx-auto flex min-h-screen max-w-6xl flex-col px-4 py-6 sm:px-6 lg:px-8">
      {/* Header */}
      <header className="mb-4 flex flex-col gap-4 rounded-2xl border border-slate-800 bg-slate-900/80 p-5 backdrop-blur sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-teal-500/15 text-teal-400 ring-1 ring-teal-500/40">
            <HeartPulse className="h-6 w-6" />
          </div>
          <div>
            <h1 className="text-xl font-bold tracking-tight text-white sm:text-2xl">
              MedSafe Rx
            </h1>
            <p className="flex items-center gap-1.5 text-xs text-slate-400 sm:text-sm">
              <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
              Drug-Drug Interaction &amp; Prescription Checker
            </p>
          </div>
        </div>

        {/* Language Toggle */}
        <div className="flex items-center gap-1 rounded-xl border border-slate-800 bg-slate-950 p-1">
          {(
            [
              { id: "english", label: "English" },
              { id: "hindi", label: "हिंदी" },
              { id: "hinglish", label: "Hinglish" },
            ] as const
          ).map((lang) => (
            <button
              key={lang.id}
              type="button"
              onClick={() => setLanguage(lang.id)}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition sm:text-sm ${
                language === lang.id
                  ? "bg-teal-500 text-slate-950 shadow"
                  : "text-slate-400 hover:text-slate-200"
              }`}
            >
              {lang.label}
            </button>
          ))}
        </div>
      </header>

      {/* Medical Safety Disclaimer */}
      <div className="mb-5 flex items-start gap-2.5 rounded-xl border border-sky-500/30 bg-sky-500/10 px-4 py-2.5 text-xs text-sky-200">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-sky-400" />
        <span>
          <strong>Medical Disclaimer:</strong> Educational safety aid only. AI
          checks can miss rare clinical factors—never stop or change prescribed
          medicines without consulting a licensed doctor or pharmacist.
        </span>
      </div>

      {error && (
        <div className="mb-5 flex items-center justify-between gap-3 rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-sm text-rose-200">
          <span>{error}</span>
          <button
            type="button"
            onClick={() => setError(null)}
            className="text-xs font-semibold text-rose-300 hover:text-white"
          >
            Dismiss
          </button>
        </div>
      )}

      <div className="grid flex-1 grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left Column: Scan or Enter Medicines */}
        <section className="flex flex-col gap-4 rounded-2xl border border-slate-800 bg-slate-900/70 p-5 lg:col-span-5">
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-300">
              <Pill className="h-4 w-4 text-teal-400" />
              Your Medicines ({medicines.length}/15)
            </h2>
            {medicines.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setMedicines([]);
                  setReport(null);
                  setScanNote(null);
                }}
                className="text-xs text-slate-400 hover:text-rose-300"
              >
                Clear all
              </button>
            )}
          </div>

          {/* Prescription Scanner */}
          <div className="rounded-xl border border-dashed border-teal-500/40 bg-teal-500/5 p-3.5">
            <input
              ref={imageInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={(e) =>
                void handleScanPrescription(e.target.files?.[0])
              }
              className="hidden"
            />
            <div className="flex items-center justify-between gap-3">
              <div className="text-xs text-slate-300">
                <strong className="block text-teal-300">
                  Scan Prescription / Strip
                </strong>
                Upload a photo (JPG/PNG, max 4 MB)
              </div>
              <button
                type="button"
                disabled={scanning}
                onClick={() => imageInputRef.current?.click()}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-teal-500/20 px-3 py-2 text-xs font-semibold text-teal-200 ring-1 ring-teal-500/40 transition hover:bg-teal-500/30 disabled:opacity-50"
              >
                {scanning ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Camera className="h-4 w-4" />
                )}
                {scanning ? "Scanning..." : "Scan Photo"}
              </button>
            </div>
            {scanNote && (
              <p className="mt-2 text-xs text-emerald-300">{scanNote}</p>
            )}
          </div>

          {/* Manual Medicine Input */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              addMedicine(medInput);
            }}
            className="flex gap-2"
          >
            <input
              type="text"
              value={medInput}
              onChange={(e) => setMedInput(e.target.value)}
              placeholder="Type medicine (e.g., Metformin 500mg)..."
              className="flex-1 rounded-xl border border-slate-800 bg-slate-950 px-3 py-2 text-sm text-slate-200 placeholder:text-slate-500 focus:border-teal-500 focus:outline-none"
            />
            <button
              type="submit"
              disabled={!medInput.trim()}
              className="inline-flex items-center gap-1 rounded-xl border border-slate-700 bg-slate-800 px-3 py-2 text-xs font-semibold text-white hover:border-teal-500 disabled:opacity-50"
            >
              <Plus className="h-4 w-4" />
              Add
            </button>
          </form>

          {/* Medicine Chips */}
          <div className="flex flex-wrap gap-2 min-h-[54px]">
            {medicines.length === 0 ? (
              <span className="text-xs text-slate-500">
                No medicines added yet. Scan a prescription or add names above.
              </span>
            ) : (
              medicines.map((med, idx) => (
                <span
                  key={`${med}-${idx}`}
                  className="inline-flex items-center gap-1.5 rounded-full border border-teal-500/40 bg-teal-500/10 px-3 py-1 text-xs font-medium text-teal-200"
                >
                  {med}
                  <button
                    type="button"
                    aria-label={`Remove ${med}`}
                    onClick={() => removeMedicine(idx)}
                    className="rounded-full p-0.5 text-teal-300/70 hover:bg-teal-500/20 hover:text-white"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </span>
              ))
            )}
          </div>

          {/* Sample Presets */}
          <div>
            <span className="mb-1.5 block text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              Quick Test Presets
            </span>
            <div className="flex flex-wrap gap-1.5">
              {SAMPLE_COMBOS.map((combo) => (
                <button
                  key={combo.label}
                  type="button"
                  onClick={() => {
                    setMedicines(combo.medicines);
                    setPatientContext(combo.context);
                    setReport(null);
                    setScanNote(null);
                    setChatHistory([]);
                  }}
                  className="rounded-full border border-slate-700 bg-slate-800/70 px-2.5 py-1 text-xs text-slate-300 transition hover:border-teal-500/60 hover:text-white"
                >
                  {combo.label}
                </button>
              ))}
            </div>
          </div>

          {/* Optional Patient Notes */}
          <div>
            <label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Optional Patient Notes (age, allergies, conditions)
            </label>
            <textarea
              value={patientContext}
              onChange={(e) => setPatientContext(e.target.value)}
              maxLength={800}
              rows={2}
              placeholder="e.g., Age 65, kidney issue, allergic to sulfa drugs..."
              className="w-full resize-none rounded-xl border border-slate-800 bg-slate-950 p-2.5 text-xs text-slate-200 placeholder:text-slate-500 focus:border-teal-500 focus:outline-none"
            />
          </div>

          <button
            type="button"
            disabled={analyzing || medicines.length === 0}
            onClick={() => void handleAnalyze()}
            className="mt-auto flex w-full items-center justify-center gap-2 rounded-xl bg-teal-500 py-2.5 text-sm font-bold text-slate-950 transition hover:bg-teal-400 disabled:opacity-50"
          >
            {analyzing ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Sparkles className="h-4 w-4" />
            )}
            {analyzing ? "Checking Interactions..." : "Check Safety & Interactions"}
          </button>
        </section>

        {/* Right Column: Safety Report & Follow-Up Q&A */}
        <section className="flex flex-col rounded-2xl border border-slate-800 bg-slate-900/70 p-5 lg:col-span-7">
          <h2 className="mb-4 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-300">
            <ShieldAlert className="h-4 w-4 text-teal-400" />
            Interaction Safety Report
          </h2>

          {!report ? (
            <div className="flex flex-1 min-h-[340px] flex-col items-center justify-center rounded-xl border border-dashed border-slate-800 bg-slate-950/40 p-6 text-center text-sm text-slate-500">
              <Pill className="mb-3 h-9 w-9 text-slate-600" />
              <p className="font-medium text-slate-300">
                Scan a prescription photo or add your medicines
              </p>
              <p className="mt-1 max-w-md text-xs text-slate-500">
                Click{" "}
                <span className="text-teal-400">
                  Check Safety &amp; Interactions
                </span>{" "}
                to see plain-language drug conflicts, symptoms to watch for, and
                doctor questions.
              </p>
            </div>
          ) : (
            <div className="flex flex-1 flex-col gap-4 overflow-y-auto pr-1 max-h-[640px]">
              {/* Overall Risk Banner */}
              {(() => {
                const style = getRiskBadgeStyle(report.overallRisk);
                return (
                  <div className={`rounded-xl border p-4 ${style.banner}`}>
                    <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                      <span
                        className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold ${style.badge}`}
                      >
                        {report.overallRisk === "Low" ? (
                          <CheckCircle2 className="h-3.5 w-3.5" />
                        ) : (
                          <AlertTriangle className="h-3.5 w-3.5" />
                        )}
                        {style.label}
                      </span>
                    </div>
                    <p className="text-sm leading-relaxed">{report.summary}</p>
                  </div>
                );
              })()}

              {/* Flagged Interactions */}
              {report.interactions.length > 0 && (
                <div className="space-y-3">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                    Flagged Medicine Combinations ({report.interactions.length})
                  </h3>
                  {report.interactions.map((item, i) => (
                    <div
                      key={i}
                      className="rounded-xl border border-slate-800 bg-slate-950/80 p-4"
                    >
                      <div className="mb-2 flex items-center justify-between gap-2">
                        <span className="text-sm font-bold text-white">
                          {item.pair}
                        </span>
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                            item.severity === "Major"
                              ? "bg-rose-500/20 text-rose-300"
                              : item.severity === "Moderate"
                              ? "bg-amber-500/20 text-amber-300"
                              : "bg-sky-500/20 text-sky-300"
                          }`}
                        >
                          {item.severity}
                        </span>
                      </div>
                      <p className="mb-2.5 text-xs leading-relaxed text-slate-300 sm:text-sm">
                        {item.simpleExplanation}
                      </p>
                      <div className="grid grid-cols-1 gap-2 text-xs sm:grid-cols-2">
                        <div className="rounded-lg bg-rose-500/10 p-2.5 text-rose-200">
                          <strong className="block text-rose-300">
                            Watch For Symptoms
                          </strong>
                          {item.watchForSymptoms}
                        </div>
                        <div className="rounded-lg bg-emerald-500/10 p-2.5 text-emerald-200">
                          <strong className="block text-emerald-300">
                            Practical Guidance
                          </strong>
                          {item.practicalGuidance}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* Food Warnings & Doctor Questions */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {report.foodAndLifestyleWarnings.length > 0 && (
                  <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-3.5">
                    <h4 className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-amber-300">
                      <Utensils className="h-3.5 w-3.5" />
                      Food &amp; Timing Precautions
                    </h4>
                    <ul className="list-disc space-y-1 pl-4 text-xs text-slate-300">
                      {report.foodAndLifestyleWarnings.map((w, i) => (
                        <li key={i}>{w}</li>
                      ))}
                    </ul>
                  </div>
                )}

                {report.questionsForDoctor.length > 0 && (
                  <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-3.5">
                    <h4 className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-teal-300">
                      <ClipboardList className="h-3.5 w-3.5" />
                      Ask Your Doctor / Pharmacist
                    </h4>
                    <ul className="list-disc space-y-1 pl-4 text-xs text-slate-300">
                      {report.questionsForDoctor.map((q, i) => (
                        <li key={i}>{q}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>

              {/* Follow-up Q&A */}
              <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-3.5">
                <h4 className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-slate-300">
                  <MessageCircle className="h-3.5 w-3.5 text-teal-400" />
                  Ask a Follow-up Question
                </h4>

                {chatHistory.length > 0 && (
                  <div className="mb-3 space-y-2 max-h-[200px] overflow-y-auto">
                    {chatHistory.map((m, idx) => (
                      <div
                        key={idx}
                        className={`rounded-lg p-2.5 text-xs leading-relaxed whitespace-pre-wrap ${
                          m.role === "user"
                            ? "ml-6 bg-teal-500/15 text-teal-100 border border-teal-500/30"
                            : "mr-4 bg-slate-900 text-slate-200 border border-slate-800"
                        }`}
                      >
                        {m.content}
                      </div>
                    ))}
                  </div>
                )}

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void handleFollowup();
                  }}
                  className="flex gap-2"
                >
                  <input
                    type="text"
                    value={question}
                    onChange={(e) => setQuestion(e.target.value)}
                    maxLength={800}
                    placeholder="e.g., Should I take these before or after food?"
                    className="flex-1 rounded-xl border border-slate-800 bg-slate-900 px-3 py-2 text-xs text-slate-200 placeholder:text-slate-500 focus:border-teal-500 focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={asking || !question.trim()}
                    className="inline-flex items-center gap-1 rounded-xl bg-teal-500 px-3.5 py-2 text-xs font-bold text-slate-950 hover:bg-teal-400 disabled:opacity-50"
                  >
                    {asking ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Send className="h-3.5 w-3.5" />
                    )}
                    Ask
                  </button>
                </form>
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
